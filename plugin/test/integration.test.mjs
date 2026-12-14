import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as settled } from 'node:timers/promises'
import { Coordinator } from '../lib/coordinator.js'

const a = '99999', b = '100000', c = '200000'
const sample = [{ id: b, name: '同名' }, { id: a, name: '同名' }, { id: c }]
const emptyTable = JSON.stringify({ service_time_sync: { battlenet: { offset_ms: 0 } }, authenticators: [] })

// 只透過共用接口接入。模擬事件可以在解除訂閱、取消讀取或換號後才送達。
async function scenario(t, selected = [a, b]) {
  const subscribers = new Set()
  const blocked = new Set()
  const notices = []
  const log = []
  let selection = selected
  const host = {
    subscribe(receiver) {
      subscribers.add(receiver)
      receiver.connection({ account: '', online: false })
      return () => subscribers.delete(receiver)
    },
    async groups() { return sample },
    allowed(id) { return !blocked.has(id) },
  }
  const services = {
    version: 'test',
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
    host, services, log, notices, subscribers, blocked, receiver,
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
        self: false, time: 42, ...extra })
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
  assert.equal(ctx.notices.filter(n => n.type === 'live').length, 3)
  ctx.message(a, '2')
  assert.deepEqual(ctx.state().chats, chats)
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

test('QQ 重連保留原訊息。後台斷線時保留既有暫存，關頁後清空', async t => {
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
  assert.deepEqual(ctx.notices.at(-1).state.chats, original)
  ctx.message(a, '3', { time: 789 })
  ctx.message(b, '1')
  assert.deepEqual(ctx.state().chats[a].map(row => row.time), [123, 789])
  assert.deepEqual(ctx.state().chats[b], original[b])
  ctx.message(b, '4', { time: 800 })
  assert.equal(ctx.state().chats[b].length, 2)
  ctx.app.detach(true)
  ctx.message(b, '5', { time: 900 })
  await ctx.app.open(ctx.deliver)
  assert.deepEqual(ctx.notices.at(-1).state.chats, {})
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

test('開頁核對設定期間關頁，晚到結果不能重新訂閱', async t => {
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
  assert.deepEqual(ctx.state().chats, {})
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
  for (let i = 0; i < 20; i++) {
    const events = []
    await ctx.app.open(event => events.push(event))
    assert.deepEqual(events.at(-1).state.chats, {})
    ctx.message(a, String(i), { time: 2 * i })
    await settled()
    assert.deepEqual(events.at(-1).state.chats[a].map(row => row.time), [2 * i])
    const count = events.length
    ctx.app.detach(true)
    ctx.message(a, 'hidden-' + i, { time: 2 * i + 1 })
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
