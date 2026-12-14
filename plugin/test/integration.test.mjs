import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as settled } from 'node:timers/promises'
import { Coordinator } from '../lib/coordinator.js'
import { Page, prefix } from '../lib/bot/page.js'
import { normalizeCommand } from '../lib/unattended/replies.js'
import { table, rows } from './fixtures/tables.mjs'

const a = '99999', b = '100000', c = '200000'
const sample = [{ id: b, name: '同名' }, { id: a, name: '同名' }, { id: c }]
const emptyTable = JSON.stringify({ service_time_sync: { battlenet: { offset_ms: 0 } }, authenticators: [] })

// 只透過共用接口接入。模擬事件可以在解除訂閱、取消讀取或換號後才送達。
async function scenario(t, selected = [a, b]) {
  const subscribers = new Set()
  const blocked = new Set()
  const notices = []
  const log = []
  const sent = []
  let selection = selected
  let rules = []
  const host = {
    subscribe(receiver) {
      subscribers.add(receiver)
      receiver.connection({ account: '', online: false })
      return () => subscribers.delete(receiver)
    },
    async groups() { return sample },
    allowed(id) { return !blocked.has(id) },
    async send(account, group, lines) {
      sent.push({ account, group, lines, at: Date.now() })
      return 'accepted'
    },
  }
  const services = {
    version: 'test',
    replies: {
      async read() { return rules },
      async save(next) {
        rules = next.map(({ command, reply }) => ({ command: normalizeCommand(command), reply }))
        return []
      },
      async render(reply) { return [reply] },
      async idle() {},
    },
    config: {
      async read() { return selection.slice() },
      async save(ids) { selection = ids.slice(); return selection.slice() },
      async idle() {},
    },
    journal: {
      missing: [],
      async start() { if (!log.length) log.push({ kind: 'start' }) },
      async write(kind, meta) { log.push({ kind, meta }) },
      async groups() { return [] },
      async query() { return [] },
    },
    tablePath: 'alias.json',
    poems: ['雲起時'],
    async readTable() { return emptyTable },
  }
  const receiver = () => {
    assert.equal(subscribers.size, 1)
    return subscribers.values().next().value
  }
  const ctx = {
    host, services, log, sent, notices, subscribers, blocked, receiver,
    deliver: notice => notices.push(notice),
    async start() {
      this.app = new Coordinator(host, services)
      await this.app.start()
      await settled()
    },
    async connect(account = '1', online = true) {
      receiver().connection({ account, online })
      await settled()
    },
    async show() {
      await this.connect()
      await this.app.open(this.deliver)
    },
    state() { return this.app.snapshot() },
    message(group, id, extra) {
      receiver().message({ account: '1', group, id, text: '訊息', nickname: '測試',
        self: false, sender:'2', plain:true, time: 42, ...extra })
    },
  }
  t.after(() => ctx.app.stop())
  await ctx.start()
  return ctx
}

test('未登入或未選群不監看。套用依群號區分同名群，移除只清該群，重開沿用設定', async t => {
  const ctx = await scenario(t, [])
  assert.equal(ctx.state().qq, 'offline')
  assert.deepEqual(ctx.state().watching, [])
  await ctx.show()
  assert.deepEqual(ctx.state().groups.map(g => g.id), [a, b, c])
  ctx.message(a, '1')
  assert.deepEqual(ctx.state().chats, {})
  await ctx.app.apply([a, b])
  assert.deepEqual(ctx.state().watching, [a, b])
  ctx.message(a, '2')
  ctx.message(b, '2')
  ctx.message(c, '2')
  assert.deepEqual(Object.keys(ctx.state().chats), [a, b])
  const retained = ctx.state().chats[b]
  await ctx.app.apply([b, c])
  assert.deepEqual(ctx.state().chats, { [b]: retained })
  await ctx.app.apply([a, b])
  assert.deepEqual(ctx.state().chats, { [b]: retained })
  await ctx.app.apply([])
  assert.deepEqual(ctx.state().chats, {})
  assert.deepEqual(ctx.state().watching, [])
  await ctx.app.stop()
  await ctx.start()
  assert.deepEqual(ctx.state().saved, [])
})

test('訊息判重區分群號與帳號，保留 20 條，缺 ID 或空 ID 只即時顯示', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  for (const group of [a, b]) {
    for (let i = 1; i <= 21; ++i) {
      ctx.message(group, String(i), { time: i, text: '甲🌙[圖片][檔案][語音]乙' })
    }
    ctx.message(group, '21')
  }
  const chats = ctx.state().chats
  for (const group of [a, b]) {
    assert.deepEqual(chats[group].map(row => row.time), Array.from({ length: 20 }, (_, i) => i + 2))
    assert.equal(chats[group][0].text, '甲🌙[圖片][檔案][語音]乙')
  }
  ctx.message(a, undefined)
  ctx.message(a, '')
  ctx.message(a, '')
  assert.deepEqual(ctx.state().chats, chats)
  assert.equal(ctx.notices.filter(n => n.type === 'live' && !n.cached).length, 3)
  ctx.message(a, '2') // 最近 20 條中最舊的一條。空 ID 及重送都不推進判重範圍。
  assert.deepEqual(ctx.state().chats, chats)
  for (const i of [1, 2]) ctx.message(a, String(i), { time: i, text: '甲🌙[圖片][檔案][語音]乙' })
  assert.deepEqual(ctx.state().chats[a].map(row => row.time), [...chats[a].slice(2).map(row => row.time), 1, 2])
  ctx.message(b, '2')
  assert.deepEqual(ctx.state().chats[b], chats[b])
  ctx.message(a, '22', { self: true, text: '自己' })
  assert.equal(ctx.state().chats[a].at(-1).text, '自己')
  await ctx.connect('2')
  assert.deepEqual(ctx.state().chats, {})
  ctx.message(a, '23')
  ctx.message(a, '22', { account: '2', text: '新帳號' })
  assert.deepEqual(ctx.state().chats[a].map(r => r.text), ['新帳號'])
})

test('首次開頁前及關頁後照常收訊。重開顯示每群最近 20 條，判重範圍跟著暫存移動', async t => {
  const ctx = await scenario(t)
  await ctx.connect()
  const incoming = i => ctx.message(a, String(i), { time: i, text: '普通訊息 ' + i })
  incoming(1)
  ctx.message(b, '1', { text: '乙群' })
  ctx.message(a, undefined)
  assert.deepEqual(ctx.notices, [])
  await ctx.app.open(ctx.deliver)
  const first = ctx.notices.at(-1).state.chats
  assert.deepEqual(first[a].map(row => row.text), ['普通訊息 1'])
  assert.deepEqual(first[b].map(row => row.text), ['乙群'])
  ctx.app.detach(true)
  for (let i = 2; i <= 20; i++) incoming(i)
  ctx.message(a, '')
  incoming(1) // 重送不刷新最舊一筆的位置
  assert.deepEqual(ctx.state().chats[a].map(row => row.time), Array.from({ length: 20 }, (_, i) => i + 1))
  incoming(21)
  incoming(1) // 已被第 21 筆擠出，可以再次接收
  ctx.message(b, '1')
  await ctx.app.open(ctx.deliver)
  const reopened = ctx.notices.at(-1).state.chats
  assert.deepEqual(reopened[a].map(row => row.time), [...Array.from({ length: 19 }, (_, i) => i + 3), 1])
  assert.deepEqual(reopened[b], first[b])
  for (let i = 3; i <= 21; i++) incoming(i)
  incoming(1)
  assert.deepEqual(ctx.state().chats, reopened)
})

test('前景普通訊息只推送一則，慢速串流恢復後補齊兩群暫存', async t => {
  const ctx = await scenario(t)
  await ctx.connect()
  const page = new Page(ctx.app, ctx.services)
  t.after(() => page.dispose())
  const response = await page.fetch(new Request('http://localhost' + prefix + '/watch', {
    method: 'POST', headers: { 'x-qqbot-page': 'a'.repeat(32) },
  }))
  const reader = response.body.getReader()
  const read = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value)).notice
  assert.equal((await read()).type, 'state')
  const snapshot = t.mock.method(ctx.app, 'snapshot')
  for (let i = 1; i <= 50; i++) ctx.message(i % 2 ? a : b, String(i), { time: i })
  assert.equal(snapshot.mock.callCount(), 0)
  const first = await read()
  assert.equal(first.type, 'live')
  assert.equal(first.chat.time, 1)
  assert.equal(first.cached, true)
  const latest = await read()
  assert.equal(snapshot.mock.callCount(), 1)
  assert.deepEqual(latest.state.chats, ctx.state().chats)
})

test('收至系統匣後即使監看串流中斷，還原及離開重開時兩群仍有最新 20 條', async t => {
  const ctx = await scenario(t)
  await ctx.connect()
  const page = new Page(ctx.app, ctx.services)
  t.after(() => page.dispose())
  const send = (route, watch, id = 'a') => page.fetch(new Request('http://localhost' + prefix + '/' + route, {
    method: 'POST', headers: { 'x-qqbot-page': id.repeat(32), 'x-qqbot-watch': String(watch) },
  }))
  const read = async reader => JSON.parse(new TextDecoder().decode((await reader.read()).value)).notice
  const first = (await send('watch', 1)).body.getReader()
  await read(first)
  const incoming = i => ctx.message(i % 2 ? a : b, String(i), { time:i })
  for (let i = 1; i <= 81; i++) incoming(i)
  assert.equal((await send('suspend', 1, 'b')).status, 409)
  await send('suspend', 1)
  await first.cancel()
  assert.equal((await send('watch', 1, 'b')).status, 409)
  for (let i = 82; i <= 180; i++) incoming(i)
  const second = (await send('watch', 2)).body.getReader()
  const { chats } = (await read(second)).state
  for (const [group, start] of [[a, 141], [b, 142]]) {
    assert.deepEqual(chats[group].map(m => m.time), Array.from({ length: 20 }, (_, i) => start + 2 * i))
  }
  await send('suspend', 1) // 晚到的舊通知不能暫停還原後的頁面
  incoming(181)
  assert.equal((await read(second)).chat.time, 181)
  await send('suspend', 2)
  await send('close', 2)
  incoming(182)
  const third = (await send('watch', 1, 'b')).body.getReader()
  const reopened = (await read(third)).state.chats
  for (const [group, start] of [[a, 143], [b, 144]]) {
    assert.deepEqual(reopened[group].map(m => m.time), Array.from({ length: 20 }, (_, i) => start + 2 * i))
  }
})

test('收匣斷流後其他瀏覽器不能搶占，原瀏覽器可在舊頁退出後重開', async t => {
  const ctx = await scenario(t)
  await ctx.connect()
  const page = new Page(ctx.app, ctx.services)
  t.after(() => page.dispose())
  const now = t.mock.method(performance, 'now', () => 0)
  const request = (id, browser, route = 'watch') => page.fetch(new Request('http://localhost' + prefix + '/' + route, {
    method: 'POST', headers: { 'x-qqbot-page': id.repeat(32), 'x-qqbot-watch': '1', 'x-qqbot-browser': browser },
  }))
  const first = (await request('a', 'desktop')).body.getReader()
  await first.read()
  await request('a', 'desktop', 'suspend')
  assert.equal((await request('b','desktop')).status, 409)
  await first.cancel()
  now.mock.mockImplementation(() => 60_000)
  ctx.message(a, '123')
  assert.equal((await request('c', 'other')).status, 409)
  const reopened = await request('b', 'desktop')
  assert.equal(reopened.status, 200)
  assert.equal((await request('a', 'desktop', 'close')).status, 409)
  const packet = await reopened.body.getReader().read()
  assert.equal(JSON.parse(new TextDecoder().decode(packet.value)).notice.state.chats[a].length, 1)
})

test('QQ 重連保留原訊息。後台斷線及關頁時繼續暫存，重連不重複', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  ctx.message(a, '1', { time: 123 })
  ctx.message(b, '1', { time: 456 })
  const original = ctx.state().chats
  await ctx.connect('1', false)
  assert.equal(ctx.state().qq, 'disconnected')
  ctx.message(a, '2')
  await ctx.connect()
  ctx.message(a, '1')
  assert.deepEqual(ctx.state().chats, original)
  ctx.app.detach(false)
  const previous = ctx.notices.length
  ctx.message(a, '3', { time: 789 })
  await ctx.app.reload()
  assert.equal(ctx.log.at(-1).kind, 'reloaded')
  assert.equal(ctx.notices.length, previous)
  assert.equal(ctx.state().qq, 'online')
  await ctx.app.open(ctx.deliver)
  assert.deepEqual(ctx.notices.at(-1).state.chats[a].map(row => row.time), [123, 789])
  ctx.message(a, '3')
  ctx.message(b, '1')
  assert.deepEqual(ctx.state().chats[a].map(row => row.time), [123, 789])
  assert.deepEqual(ctx.state().chats[b], original[b])
  ctx.message(b, '4', { time: 800 })
  assert.equal(ctx.state().chats[b].length, 2)
  ctx.app.detach(true)
  ctx.message(b, '5', { time: 900 })
  await ctx.app.open(ctx.deliver)
  assert.deepEqual(ctx.notices.at(-1).state.chats[b].map(row => row.time), [456, 800, 900])
  assert.deepEqual(ctx.log.filter(r => ['offline', 'online'].includes(r.kind)).map(r => r.kind), ['offline', 'online'])
})

test('後台斷線期間受限、退群及恢復。列表失敗仍沿用已確認狀態，只清受影響的群聊', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  ctx.message(a, '1')
  ctx.message(b, '1')
  const retained = ctx.state().chats[b]
  ctx.app.detach(false)
  ctx.blocked.add(a)
  ctx.receiver().scope()
  ctx.host.groups = async () => { throw new Error('第二頁載入失敗') }
  await ctx.app.refresh()
  assert.equal(ctx.state().loading, 'error')
  assert.equal(ctx.state().groups[0].restricted, true)
  assert.equal(ctx.state().groups[0].absent, false)
  assert.deepEqual(ctx.state().watching, [b])
  assert.deepEqual(ctx.state().saved, [a, b])
  ctx.blocked.clear()
  ctx.receiver().scope()
  assert.deepEqual(ctx.state().watching, [a, b])
  await ctx.app.open(ctx.deliver)
  assert.deepEqual(ctx.state().chats, { [b]: retained })
  ctx.message(a, '2')
  ctx.app.detach(false)
  ctx.host.groups = async () => [{ id: b }]
  await ctx.app.refresh()
  assert.equal(ctx.state().groups[0].absent, true)
  assert.deepEqual(ctx.state().watching, [b])
  ctx.host.groups = async () => sample
  await ctx.app.refresh()
  await ctx.app.open(ctx.deliver)
  assert.deepEqual(ctx.state().watching, [a, b])
  assert.deepEqual(ctx.state().chats, { [b]: retained })
})

test('換號時中止舊群列表，保存選群及重新載入資料表繼續完成，換回不接續舊工作', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  ctx.message(a, '1')
  const stale = Promise.withResolvers()
  const save = Promise.withResolvers()
  const table = Promise.withResolvers()
  let signal
  ctx.host.groups = async (_account, current) => {
    signal = current
    return stale.promise
  }
  ctx.services.config.save = async ids => { await save.promise; return ids }
  let reads = 0
  ctx.services.readTable = () => { ++reads; return table.promise }
  const refresh = ctx.app.refresh()
  const apply = ctx.app.apply([b, c])
  const reload = ctx.app.reload()
  const duplicate = ctx.app.reload()
  assert.equal(ctx.state().pending, true)
  assert.equal(ctx.state().table.status, 'loading')
  ctx.host.groups = async () => [{ id: b }]
  ctx.app.detach(false)
  await ctx.connect('2')
  assert.ok(signal.aborted)
  assert.deepEqual(ctx.state().chats, {})
  assert.deepEqual(ctx.state().watching, [b])
  ctx.host.groups = async () => sample
  await ctx.connect()
  stale.resolve([{ id: a }])
  save.resolve()
  table.resolve(emptyTable)
  await Promise.all([refresh, apply, reload, duplicate])
  assert.equal(reads, 1)
  assert.equal(ctx.state().pending, false)
  assert.equal(ctx.state().table.status, 'ready')
  assert.deepEqual(ctx.state().watching, [b, c])
  assert.deepEqual(ctx.state().groups.map(g => g.id), [a, b, c])
  assert.equal(ctx.log.filter(r => r.kind === 'reloaded').length, 1)
  assert.equal(ctx.log.filter(r => r.kind === 'saved').length, 1)
})

test('開頁核對設定期間關頁，晚到結果不能重新訂閱，後端仍暫存訊息', async t => {
  const ctx = await scenario(t)
  await ctx.connect()
  const read = Promise.withResolvers()
  ctx.services.config.read = () => read.promise
  const opening = ctx.app.open(ctx.deliver)
  ctx.app.detach(true)
  read.resolve([a, b])
  await opening
  ctx.message(a, '1')
  await settled()
  assert.deepEqual(ctx.notices, [])
  assert.deepEqual(ctx.state().chats[a].map(row => row.text), ['訊息'])
})

test('停用後忽略晚到群列表、訊息與資料表，原訂閱已解除，重啟取得新狀態', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  const old = ctx.receiver()
  const oldTable = Promise.withResolvers()
  const oldGroups = Promise.withResolvers()
  ctx.services.readTable = () => oldTable.promise
  ctx.host.groups = () => oldGroups.promise
  const loading = ctx.app.reload()
  const refresh = ctx.app.refresh()
  await ctx.app.stop()
  assert.equal(ctx.subscribers.size, 0)
  const count = ctx.notices.length
  ctx.services.readTable = async () => emptyTable
  ctx.host.groups = async () => [{ id: b }]
  await ctx.start()
  await ctx.connect()
  old.message({ account: '1', group: b, id: '1', time: 1, text: '晚到' })
  oldGroups.resolve(sample)
  oldTable.resolve(emptyTable)
  await Promise.all([loading, refresh])
  assert.equal(ctx.notices.length, count)
  assert.deepEqual(ctx.state().watching, [b])
  assert.equal(ctx.log.filter(r => r.kind === 'reloaded').length, 0)
  await ctx.app.open(ctx.deliver)
  ctx.message(b, '1')
  assert.deepEqual(ctx.state().chats[b].map(row => row.text), ['訊息'])
})

test('選群與設定檔及生效清單相同，略過讀寫、日誌及狀態推送', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  const { config } = ctx.services
  t.mock.method(config, 'read')
  t.mock.method(config, 'save')
  const before = [ctx.log.length, ctx.notices.length]
  await ctx.app.apply([a, b])
  assert.equal(config.read.mock.callCount(), 0)
  assert.equal(config.save.mock.callCount(), 0)
  assert.deepEqual([ctx.log.length, ctx.notices.length], before)
})

test('選群保存失敗可重試。保存後套用失敗沿用原清單，重開及重試只讀檔一次', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  const store = ctx.services.config
  const save = store.save
  let writes = 0
  store.save = async ids => {
    if (!writes++) throw Error('套用失敗，請重試。')
    return save(ids)
  }
  await ctx.app.apply([b,c])
  assert.deepEqual(ctx.state().saved,[a,b])
  assert.deepEqual(ctx.state().active,[a,b])
  assert.deepEqual(ctx.state().failed,[b,c])
  ctx.host.allowed = () => { throw Error('宿主未就緒') }
  await ctx.app.apply([b,c])
  ctx.app.detach(true)
  await ctx.app.open(ctx.deliver)
  assert.deepEqual(ctx.state().saved,[b,c])
  assert.deepEqual(ctx.state().failed,[b,c])
  await ctx.app.apply([b,c])
  assert.deepEqual(ctx.state().active,[a,b])
  ctx.host.allowed = () => true
  await ctx.app.apply([b,c])
  assert.deepEqual(ctx.state().active,[b,c])
  assert.equal(ctx.state().failed,undefined)
  assert.equal(writes,2)
})

test('同次入群只查一次列表，退群、重新入群和失敗後重試仍重新查詢', async t => {
  const ctx = await scenario(t)
  ctx.host.groups = async () => [{ id: b }]
  await ctx.show()
  const pending = Promise.withResolvers()
  ctx.host.groups = t.mock.fn(() => pending.promise)
  const change = joined => ctx.receiver().refresh({ group: a, joined })
  change(true)
  change(true)
  pending.resolve(sample)
  await settled()
  change(true)
  assert.equal(ctx.host.groups.mock.callCount(), 1)
  assert.deepEqual(ctx.state().watching, [a, b])
  change(false)
  change(true)
  await settled()
  assert.equal(ctx.host.groups.mock.callCount(), 3)
  ctx.host.groups = async () => { throw Error('離線') }
  change(false)
  await settled()
  assert.equal(ctx.state().loading, 'error')
  ctx.host.groups = async () => [{ id: b }]
  change(false)
  await settled()
  assert.deepEqual(ctx.state().watching, [b])
})

test('限制期間加入的群沒有入群通知，放行後更新一次列表，不自動勾選', async t => {
  const ctx = await scenario(t, [a])
  ctx.blocked.add(b)
  ctx.host.groups = async () => [{ id: a }]
  await ctx.show()
  ctx.app.detach(true)
  ctx.host.groups = t.mock.fn(async () => [{ id: a }, { id: b }])
  ctx.blocked.clear()
  ctx.receiver().scope()
  await settled()
  await ctx.app.open(ctx.deliver)
  assert.equal(ctx.host.groups.mock.callCount(), 1)
  assert.deepEqual(ctx.state().groups.map(g => g.id), [a, b])
  assert.deepEqual(ctx.state().watching, [a])
})

test('解除宿主限制時重新核對入退群，失去的群組不再監看', async t => {
  const ctx = await scenario(t)
  await ctx.show()
  ctx.blocked.add(a)
  ctx.receiver().scope()
  ctx.host.groups = async () => [{id:b}]
  ctx.blocked.clear()
  ctx.receiver().scope()
  await settled()
  assert.deepEqual(ctx.state().watching,[b])
  assert.equal(ctx.state().groups.find(row=>row.id===a).absent,true)
})

test('連續開關後台 20 次、重載 10 次，舊後台不再更新，訂閱及事件均不累積', async t => {
  const ctx = await scenario(t)
  await ctx.connect()
  const times = []
  for (let i = 0; i < 20; i++) {
    const events = []
    await ctx.app.open(event => events.push(event))
    assert.deepEqual((events.at(-1).state.chats[a] ?? []).map(row => row.time), times.slice(-20))
    ctx.message(a, String(i), { time: 2 * i })
    times.push(2 * i)
    await settled()
    assert.equal(events.at(-1).chat.time, times.at(-1))
    assert.deepEqual(ctx.state().chats[a].map(row => row.time), times.slice(-20))
    const count = events.length
    ctx.app.detach(true)
    ctx.message(a, 'hidden-' + i, { time: 2 * i + 1 })
    times.push(2 * i + 1)
    await settled()
    assert.equal(events.length, count)
  }
  for (let i = 0; i < 10; i++) {
    const previous = ctx.receiver()
    await ctx.app.stop()
    assert.equal(ctx.subscribers.size, 0)
    await ctx.start()
    await ctx.show()
    assert.deepEqual(ctx.state().chats, {})
    previous.message({ account: '1', group: a, id: 'late', time: 1, text: '過期' })
    ctx.message(a, '1')
    ctx.message(a, '1')
    assert.equal(ctx.state().chats[a].length, 1)
  }
  assert.equal(ctx.log.filter(r => r.kind === 'stop').length, 10)
  assert.equal(ctx.log.filter(r => r.kind === 'connected').length, 11)
})

async function replies(t) {
  const ctx = await scenario(t, [a,b,c])
  const start = 1111111108750
  t.mock.timers.enable({ apis: ['Date','setTimeout'], now: start })
  t.mock.method(performance, 'now', () => Date.now() - start)
  const data = rows(2)
  data[0].alias = 'A'
  data[0].secret = Buffer.from('12345678901234567890').toString('hex')
  data[1].alias = '-B'
  ctx.services.readTable = async () => table(data, 250)
  await ctx.app.reload()
  await ctx.show()
  let next = 0
  ctx.ask = (group, text = '-A', sender = '2') => ctx.message(group, String(++next), { text, sender })
  ctx.tick = async ms => { t.mock.timers.tick(ms); await settled() }
  return ctx
}

test('跨核心同群合併、逐行提及、跨群排隊，發送才按當下週期生成。後台關閉仍處理', async t => {
  const ctx = await replies(t)
  ctx.ask(c)
  assert.deepEqual(ctx.sent[0].lines, [{parts:['07081804 | 雲起時'], people:['2']}])
  await ctx.tick(200)
  ctx.ask(a)
  ctx.ask(a)
  ctx.ask(a,'-A','3')
  await ctx.tick(100)
  ctx.ask(b,'-B')
  await ctx.tick(100)
  ctx.ask(a,'-B')
  ctx.message(a,'2',{text:'-A'})
  assert.equal(ctx.state().chats[a].length,4)
  ctx.app.detach(false)
  await ctx.tick(1599)
  assert.equal(ctx.sent.length,1)
  await ctx.tick(1)
  assert.equal(ctx.sent[1].lines.length,2)
  assert.deepEqual(ctx.sent[1].lines[0],{parts:['14050471 | 雲起時'],people:['2','3']})
  assert.match(ctx.sent[1].lines[1].parts[0],/^[0-9]{8} [|] 雲起時$/)
  assert.deepEqual(ctx.sent[1].lines[1].people,['2'])
  const result = ctx.log.find(row => row.kind === 'accepted' && row.meta.group === a)
  assert.deepEqual(result.meta,{group:a,prefix:'-',received:ctx.sent[0].at+200,count:4})
  ctx.app.detach(true)
  ctx.message(a,'2',{text:'-A'})
  ctx.ask(a)
  await ctx.tick(2000)
  await ctx.tick(2000)
  assert.deepEqual(ctx.sent.map(v => [v.group,v.at-ctx.sent[0].at]),[[c,0],[a,2000],[b,4000],[a,6000]])
  assert.equal(ctx.log.filter(row=>row.kind==='received').length,7)
  assert.deepEqual(ctx.state().chats[a].map(row => row.text), ['-A', '-A', '-A', '-B', '-A'])
  assert.doesNotMatch(JSON.stringify(ctx.log),/雲起時|07081804|14050471|-A|-B/)
})

test('只處理完整純文字。有圖、空白、無 ID、自己的訊息和沒有請求人均不入列', async t => {
  const ctx = await replies(t)
  for (const text of ['-a','-A -B','-A\n-B','-A\n','-A ',' -A','- A','-A\t','-A　','--B']) ctx.ask(a,text)
  ctx.message(a,'img',{text:'-A',plain:false})
  ctx.message(a,'self',{text:'-A',self:true})
  ctx.message(a,'other',{text:'-A',sender:undefined})
  for (const id of ['', undefined]) ctx.message(a,id,{text:'-A'})
  ctx.ask('300000')
  assert.equal(ctx.sent.length,0)
  ctx.ask(a)
  assert.equal(ctx.sent.length,1)
  await ctx.tick(4000)
  assert.equal(ctx.sent.length,1)
})

test('套用移除、退群及宿主排除只清該群，其餘群仍遵守原間隔', async t => {
  const ctx = await replies(t)
  for (const action of ['apply','leave','scope']) {
    ctx.ask(c)
    ctx.ask(a)
    ctx.ask(b)
    if (action === 'apply') await ctx.app.apply([b,c])
    if (action === 'leave') { ctx.host.groups = async () => sample.filter(g => g.id !== a); await ctx.app.refresh() }
    if (action === 'scope') { ctx.blocked.add(a); ctx.receiver().scope() }
    ctx.blocked.clear()
    ctx.host.groups = async () => sample
    await ctx.app.apply([a,b,c])
    await ctx.app.refresh()
    await ctx.tick(1999)
    assert.equal(ctx.sent.at(-1).group,c)
    await ctx.tick(1)
    assert.equal(ctx.sent.at(-1).group,b)
    await ctx.tick(2000)
  }
  assert.deepEqual(ctx.sent.map(v=>v.group),[c,b,c,b,c,b])
})

test('斷線、換號、重讀成功或失敗及停用均清空佇列，恢復後不補發', async t => {
  const ctx = await replies(t)
  const read = ctx.services.readTable
  for (const op of ['offline','switch','load','error','stop']) {
    ctx.ask(c)
    ctx.ask(a)
    ctx.ask(b)
    if (op === 'offline') { await ctx.connect('1',false); await ctx.connect() }
    if (op === 'switch') { await ctx.connect('2'); await ctx.connect() }
    if (op === 'load' || op === 'error') {
      if (op === 'error') ctx.services.readTable = async () => '{'
      const loading = ctx.app.reload()
      ctx.ask(a)
      await loading
      if (op === 'error') {
        ctx.ask(b)
        ctx.services.readTable = read
        await ctx.app.reload()
      }
    }
    if (op === 'stop') await ctx.app.stop()
    await ctx.tick(6000)
  }
  assert.deepEqual(ctx.sent.map(v=>v.group),[c,c,c,c,c])
})

test('明確失敗、結果不明、逾時均不重送。逾時和換號後不採用晚到的回覆', async t => {
  const ctx = await replies(t)
  const timeout = Promise.withResolvers(), switched = Promise.withResolvers()
  const results = ['failed','unknown',timeout.promise,switched.promise]
  ctx.host.send = t.mock.fn(async () => results.shift())
  for (let i=0; i<3; ++i) { ctx.ask(a); await ctx.tick(2000) }
  await ctx.tick(15000)
  timeout.resolve('accepted')
  ctx.ask(a)
  await ctx.connect('2')
  await ctx.connect()
  switched.resolve('accepted')
  await ctx.tick(20000)
  assert.equal(ctx.host.send.mock.callCount(),4)
  assert.deepEqual(ctx.log.filter(r => r.meta?.group && r.kind!=='received').map(r=>r.kind),['failed','unknown','unknown'])
})

const guide = { command: '!Guide', reply: '  https://xxxx.com  🌟\n12.2PTR 測試指南  ' }
const meeting = { command: '!集合', reply: '週五集合' }

test('自動回覆只認完整純文字，資料表不可用時仍能於關頁後回覆，收訊不讀檔', async t => {
  const ctx = await scenario(t)
  await ctx.app.applyReplies([guide])
  ctx.services.readTable = async () => { throw Error() }
  await ctx.app.reload()
  assert.equal(ctx.state().table.status, 'error')
  const read = t.mock.method(ctx.services.replies, 'read')
  await ctx.connect()
  for (const text of ['!guide','Guide','!Guide ',' !Guide','!Guide\n','!Guide !Guide','!Gu　ide','！Guide']) {
    ctx.message(a, text, { text })
  }
  for (const bad of [{ plain:false }, { self:true }, { sender:undefined }, { id:'' }, { id:undefined }]) {
    ctx.message(a, JSON.stringify(bad), { text:guide.command, ...bad })
  }
  ctx.message(c, '未追蹤', { text:guide.command })
  ctx.message(a, '收到', { text:guide.command })
  ctx.message(a, '收到', { text:guide.command })
  await settled()
  assert.equal(ctx.log.filter(item => item.kind === 'received').length, 1)
  assert.deepEqual(ctx.sent.map(item => item.lines), [[{ parts:[guide.reply], people:['2'] }]])
  assert.equal(read.mock.callCount(), 0)
  assert.doesNotMatch(JSON.stringify(ctx.log), /Guide|xxxx|測試指南/)
})

test('同群不同前綴分開排隊，跨群共用 2 秒。合併保持首筆順序及每條指令的提及', async t => {
  const ctx = await replies(t)
  await ctx.app.applyReplies([guide, meeting])
  ctx.ask(c)
  ctx.ask(a, guide.command)
  ctx.ask(b)
  ctx.ask(a)
  ctx.ask(a, meeting.command, '4')
  ctx.ask(a, '-B')
  ctx.ask(a, guide.command, '3')
  ctx.ask(a, guide.command)
  ctx.app.suspend()
  await ctx.tick(1999)
  assert.equal(ctx.sent.length,1)
  await ctx.tick(1)
  assert.deepEqual(ctx.sent[1].lines, [
    { parts:[guide.reply], people:['2','3'] },
    { parts:[meeting.reply], people:['4'] },
  ])
  const accepted = ctx.log.filter(item => item.kind === 'accepted').at(-1).meta
  assert.equal(accepted.prefix,'!')
  assert.equal(accepted.count,4)
  await ctx.tick(2000)
  await ctx.tick(2000)
  assert.deepEqual(ctx.sent.map(v => [v.group,v.at-ctx.sent[0].at]), [[c,0],[a,2000],[b,4000],[a,6000]])
  assert.equal(ctx.sent[3].lines.length, 2)
})

test('未變更及保存失敗保留規則和排隊。重試成功只取消所有群的 !，重載失敗只停用 !', async t => {
  const ctx = await replies(t)
  await ctx.app.applyReplies([guide, meeting])
  const store = ctx.services.replies
  const save = t.mock.method(store, 'save')
  const updated = [{ ...guide, reply:'新版' }, meeting]
  ctx.ask(c)
  ctx.ask(a, meeting.command)
  await ctx.app.applyReplies([{ ...guide, command:'Guide' }, meeting])
  assert.equal(save.mock.callCount(), 0)
  save.mock.mockImplementationOnce(async () => { throw Error('套用失敗，請重試。') })
  await assert.rejects(ctx.app.applyReplies(updated))
  assert.deepEqual(ctx.app.replyRules(), [guide, meeting])
  await ctx.tick(2000)
  assert.equal(ctx.sent[1].lines[0].parts[0], meeting.reply)
  for (const fail of [false, true]) {
    const before = ctx.sent.length
    ctx.ask(b, meeting.command)
    ctx.ask(a)
    ctx.ask(a, guide.command)
    ctx.ask(b)
    const loading = Promise.withResolvers()
    store.read = () => loading.promise
    const applying = ctx.app.applyReplies(fail ? [meeting] : updated)
    await settled()
    ctx.ask(c, meeting.command)
    if (fail) loading.reject(Error('自動回覆檔損毀，請修復後重載外掛。'))
    else loading.resolve(updated)
    if (fail) await assert.rejects(applying)
    else await applying
    await ctx.tick(2000)
    await ctx.tick(2000)
    assert.deepEqual(ctx.sent.slice(before).map(item => item.group),[a,b])
    ctx.ask(c, guide.command)
    await ctx.tick(2000)
    assert.equal(ctx.sent.length, before + (fail ? 2 : 3))
    if (fail) assert.match(ctx.state().replies.error,/修復/)
    else assert.deepEqual(ctx.sent.at(-1).lines[0].parts, ['新版'])
  }
})

test('資料表成功或失敗重載只取消 - ，保留兩群 ! 的順序和間隔', async t => {
  const ctx = await replies(t)
  await ctx.app.applyReplies([guide])
  for (const fail of [false,true]) {
    ctx.ask(c)
    ctx.ask(b)
    ctx.ask(a, guide.command)
    ctx.ask(a)
    ctx.ask(b, guide.command)
    if (fail) ctx.services.readTable = async () => '{'
    await ctx.app.reload()
    await ctx.tick(2000)
    await ctx.tick(2000)
    await ctx.tick(2000)
  }
  assert.deepEqual(ctx.sent.map(item => item.group), [c,a,b,c,a,b])
  assert.deepEqual(ctx.sent.filter(item => item.group !== c).map(item => item.lines[0].parts[0]),
    Array(4).fill(guide.reply))
})

test('缺圖僅略過該指令。等候讀圖仍可合併請求人，從實際發送開始計算間隔', async t => {
  const ctx = await replies(t)
  const pic = { command:'!圖片', reply:'前[圖片:集合.gif]後' }
  await ctx.app.applyReplies([guide, pic])
  const reading = Promise.withResolvers()
  ctx.services.replies.render = async text => text === pic.reply ? reading.promise : [text]
  ctx.ask(c)
  ctx.ask(a, guide.command)
  await ctx.tick(1000)
  ctx.ask(a, pic.command, '6')
  ctx.ask(b)
  await ctx.tick(1000)
  ctx.ask(a, guide.command, '4')
  await ctx.tick(450)
  reading.reject(Error('集合.gif'))
  await settled()
  assert.deepEqual(ctx.sent[1].lines, [{ parts:[guide.reply], people:['2','4'] }])
  const timeline = ctx.log.filter(item => item.meta?.group === a && item.kind !== 'received')
  assert.deepEqual(timeline.map(item => [item.kind, item.meta.received - ctx.sent[0].at, item.meta.count]),
    [['imageFailed',1000,undefined],['accepted',0,2]])
  assert.doesNotMatch(JSON.stringify(ctx.log), /gif|指南|圖片/)
  await ctx.tick(1999)
  assert.equal(ctx.sent.length, 2)
  await ctx.tick(1)
  assert.equal(ctx.sent[2].group, b)
})

test('讀圖中取消追蹤、重載、斷線、換號或停用後，不發送晚到的舊回覆', async t => {
  const ctx = await replies(t)
  for (const op of ['remove','reload','disconnect','switch','stop']) {
    const reading = Promise.withResolvers()
    await ctx.app.applyReplies([{ ...meeting, reply:op + '[圖片:集合.gif]' }])
    ctx.services.replies.render = () => reading.promise
    ctx.ask(a,meeting.command)
    if (op === 'remove') { await ctx.app.apply([b,c]); await ctx.app.apply([a,b,c]) }
    if (op === 'reload') await ctx.app.applyReplies([meeting])
    if (op === 'disconnect') { await ctx.connect('1',false); await ctx.connect() }
    if (op === 'switch') { await ctx.connect('2'); await ctx.connect() }
    if (op === 'stop') await ctx.app.stop()
    reading.resolve(['過期'])
    await ctx.tick(2000)
  }
  assert.equal(ctx.sent.length, 0)
})
