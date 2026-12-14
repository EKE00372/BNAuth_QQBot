import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { ConfigStore, ReplyStore, readPoems } from '../lib/bot/files.js'
import { Journal } from '../lib/bot/logs.js'
import { sandbox } from './fixtures/files.mjs'

const a = '99999', b = '100000', c = '200000'
const guide = { command: '測試', secondCommand: '测试', reply: '  https://xxxx.com 🌟\n12.2PTR 測試指南  ' }
const meeting = { command: '!Go', reply: '集合', enabled: true }

test('舊選群套用兩欄，重開及未變更不重寫，任一欄變更才保存新格式', async t => {
  const root = await sandbox(t)
  const path = join(root, 'config.json')
  const original = JSON.stringify([b,a])
  await fs.writeFile(path, original)
  const store = new ConfigStore(root)
  const old = { replies: [a,b], codes: [a,b] }
  assert.deepEqual(await store.read(), old)
  await store.save(old)
  assert.equal(await fs.readFile(path, 'utf8'), original)
  const next = { ...old, codes: [a] }
  await store.save(next)
  assert.deepEqual(await new ConfigStore(root).read(), next)
})

for (const { file, Store, input, saved, invalid, damaged, empty, next } of [
  {
    file: 'config.json', Store: ConfigStore, input: { replies: [b,a,b], codes: [a] },
    saved: { replies: [a,b], codes: [a] }, next: { replies: [a], codes: [b] }, empty: { replies: [], codes: [] },
    invalid: ['[1]', '[""]', '["123 "]', '["12a"]', '{"codes":[]}', '{"replies":["1"],"codes":[2]}'], damaged: /設定檔損毀/,
  },
  {
    file: 'replies.json', Store: ReplyStore, input: [guide, meeting], empty: [], next: [meeting],
    saved: [{ ...guide, enabled: true, command: '!測試', secondCommand: '!测试' }, meeting], damaged: /自動回覆檔損毀/,
    invalid: ['[null]', '[{"command":1,"reply":""}]',
      JSON.stringify([{ ...guide, enabled: 'false' }]),
      JSON.stringify([{ ...guide, secondCommand: 1 }]), JSON.stringify([meeting, { ...guide, secondCommand: 'Go' }]),
      JSON.stringify([{ ...guide, reply: '  ' }])],
  },
]) {
  test(file + ' 缺檔不建立，讀取等候保存完成，重開後未變更不重寫', async t => {
    const root = await sandbox(t)
    const path = join(root, file)
    const store = new Store(root)
    assert.deepEqual(await store.read(), empty)
    await store.save(empty)
    assert.deepEqual(await fs.readdir(root), [])
    const writing = store.save(input)
    assert.deepEqual(await store.read(), saved)
    assert.deepEqual(await writing, Store === ConfigStore ? saved : [])
    assert.deepEqual(JSON.parse(await fs.readFile(path, 'utf8')), saved)
    const manual = JSON.stringify(input, null, 2)
    await fs.writeFile(path, manual)
    const reopened = new Store(root)
    assert.deepEqual(await reopened.read(), saved)
    await reopened.save(saved)
    assert.equal(await fs.readFile(path, 'utf8'), manual)
    await reopened.save(empty)
    assert.equal(await fs.readFile(path, 'utf8'), JSON.stringify(empty))
    assert.deepEqual(await new Store(root).read(), empty)
  })

  test(file + ' 損毀或讀取失敗時保留原檔，修復後重新讀取', async t => {
    const root = await sandbox(t)
    const path = join(root, file)
    const store = new Store(root)
    for (const data of ['', '[', '{}', Buffer.from([0xff]), ...invalid]) {
      await fs.writeFile(path, data)
      await assert.rejects(store.read(), damaged)
      await assert.rejects(store.save(input), damaged)
      assert.deepEqual(await fs.readFile(path), Buffer.from(data))
    }
    await fs.unlink(path)
    await fs.mkdir(path)
    await assert.rejects(store.read(), /讀取失敗，請檢查權限/)
    await fs.rmdir(path)
    await fs.writeFile(path, JSON.stringify(input))
    assert.deepEqual(await store.read(), saved)
  })

  test(file + ' 替換失敗保留原清單，重試成功後不再寫檔', async t => {
    const root = await sandbox(t)
    const store = new Store(root)
    await store.save(input)
    const blocked = t.mock.method(fs, 'rename', async () => { throw Error('locked') })
    await assert.rejects(store.save(next), /套用失敗，請重試。/)
    assert.deepEqual(await store.read(), saved)
    assert.deepEqual(await fs.readdir(root), [file])
    blocked.mock.restore()
    const writes = t.mock.method(fs, 'writeFile')
    await store.save(next)
    await store.save(next)
    assert.equal(writes.mock.callCount(), 1)
    assert.deepEqual(await new Store(root).read(), next)
  })
}

test('舊版單指令可直接增刪第二指令，重複或含空白時只提示相關欄位且不寫檔', async t => {
  const root = await sandbox(t)
  const path = join(root, 'replies.json')
  const original = JSON.stringify([{ command: meeting.command, reply: meeting.reply }], null, 2)
  await fs.writeFile(path, original)
  const store = new ReplyStore(root)
  assert.deepEqual(await store.read(), [meeting])
  const empty = { ...meeting, secondCommand: '' }
  await store.save([empty])
  const fields = async rules => (await store.save(rules)).map(({ index, field }) => [index, field])
  assert.deepEqual(await fields([{ ...meeting, secondCommand: 'Go' }]), [[0, 'command'], [0, 'secondCommand']])
  assert.deepEqual(await fields([{ ...guide, secondCommand: 'Go', enabled: false }, meeting]), [[0, 'secondCommand'], [1, 'command']])
  assert.deepEqual(await fields([{ ...meeting, secondCommand: 'A B' }]), [[0, 'secondCommand']])
  assert.equal(await fs.readFile(path, 'utf8'), original)
  await store.save([{ ...meeting, secondCommand: 'go' }])
  assert.deepEqual(await new ReplyStore(root).read(), [{ ...meeting, secondCommand: '!go' }])
  await store.save([empty])
  assert.deepEqual(JSON.parse(await fs.readFile(path, 'utf8')), [meeting])
})

test('詩句只保留非空行，缺檔、讀取或編碼失敗與無可用詩句共用替代文字', async t => {
  const root = await sandbox(t)
  const path = join(root, 'poem.txt')
  const fallback = ['肚子空空，不會唸詩']
  assert.deepEqual(await readPoems(root), fallback)
  await fs.mkdir(path)
  assert.deepEqual(await readPoems(root), fallback)
  await fs.rmdir(path)
  for (const data of ['', '\r\n  \n\t\n　', Buffer.from([0x41, 0x0a, 0xff])]) {
    await fs.writeFile(path, data)
    assert.deepEqual(await readPoems(root), fallback)
  }
  await fs.writeFile(path, '\ufeff甲\r\n\n  \n乙 🌙\n')
  assert.deepEqual(await readPoems(root), ['甲', '乙 🌙'])
})

const moduleURL = new URL('../lib/bot/logs.js', import.meta.url)
const history = async root => (await fs.readdir(join(root, 'logs'))).filter(name => name.endsWith('.log')).sort()
const logPath = (root, name) => join(root, 'logs', name)
const all = { full: true }

// 準備前十次啟動的日誌，第三份缺少停止紀錄。只在驗證跨程序行為時啟動 Node。
async function previousLogs(root) {
  await fs.mkdir(join(root, 'logs'))
  for (let i = 1; i <= 10; i++) {
    const time = 1_700_000_000_000 + i * 1000
    const rows = [{ time, source: 'BNAuth QQBot', stage: '啟動', result: '已啟動' }]
    if (i !== 3) rows.push({ time: time + 1, source: 'BNAuth QQBot', stage: '停止', result: '已停止' })
    const text = rows.map(row => JSON.stringify(row)).join('\n') + '\n'
    await fs.writeFile(logPath(root, 'qqbot-' + time + '.log'), text)
  }
  return history(root)
}

async function startAnotherProcess(root, messages = 0) {
  const program = `
    import { Journal } from ${JSON.stringify(moduleURL.href)}
    const log = new Journal(process.argv[1])
    await log.start()
    for (let i = 0; i < Number(process.argv[2]); i++) {
      await log.write('received', { group: '${b}', received: Date.now() })
    }
    if (log.missing.length) process.exitCode = 1
  `
  await promisify(execFile)(process.execPath, ['--input-type=module', '-e', program, root, String(messages)])
}

test('第 11 次啟動先失敗，保留前 10 份，恢復後首筆為啟動，註明缺漏再記新事件', async t => {
  const root = await sandbox(t)
  const before = await previousLogs(root)
  const log = new Journal(root)
  const blocked = t.mock.method(fs, 'writeFile', async () => { throw new Error('access denied') })
  await log.start()
  assert.deepEqual(await history(root), before)
  assert.equal(log.missing.length, 1)
  blocked.mock.restore()
  await log.write('online')
  const after = await history(root)
  assert.equal(after.length, 10)
  assert.deepEqual(after.slice(0, 9), before.slice(1))
  const rows = await log.query(all)
  assert.equal(rows.filter(row => row.stage === '啟動').length, 10)
  assert.equal(rows.filter(row => row.stage === '停止').length, 8)
  assert.deepEqual(rows.slice(0, 3).map(row => row.stage), ['重連', '寫入', '啟動'])
  assert.match(rows[1].detail, /缺漏/)
  assert.deepEqual(log.missing, [])
})

test('最舊檔案被占用時暫留 11 份，下一個程序啟動才清理，忽略空檔', async t => {
  const root = await sandbox(t)
  const before = await previousLogs(root)
  const empty = 'qqbot-1000000000000.log'
  await fs.writeFile(logPath(root, empty), '')
  const blocked = t.mock.method(fs, 'unlink', async () => { throw new Error('locked') })
  const log = new Journal(root)
  await log.start()
  assert.equal(blocked.mock.callCount(), 1)
  assert.equal(blocked.mock.calls[0].arguments[0], logPath(root, before[0]))
  blocked.mock.restore()
  await log.write('offline')
  await new Journal(root).start()
  assert.equal((await history(root)).length, 12)
  await startAnotherProcess(root)
  const after = await history(root)
  assert.equal(after.length, 11)
  assert.equal(after[0], empty)
  assert.deepEqual(after.slice(1, 9), before.slice(2))
})

test('同一程序重載 10 次持續記錄，同一時間提交的寫入按順序完成', async t => {
  const root = await sandbox(t)
  for (let n = 0; n < 10; n++) {
    const { Journal: Fresh } = await import(moduleURL.href + '?reload=' + n)
    const log = new Fresh(root)
    await log.start()
    void log.write('connected')
    void log.write('stop')
    await log.idle()
  }
  assert.equal((await history(root)).length, 1)
  const rows = await new Journal(root).query(all)
  assert.equal(rows.length, 21)
  assert.equal(rows.at(-1).stage, '啟動')
  for (let i = 0; i < 20; i += 2) {
    assert.deepEqual(rows.slice(i, i + 2).map(r => r.stage), ['停止', '登入'])
  }
})

test('跨檔篩選從全部紀錄取最近十筆，完整日誌可搜尋、按時間篩選並回報讀取失敗', async t => {
  const root = await sandbox(t)
  const log = new Journal(root)
  await log.start()
  await startAnotherProcess(root, 12)
  await log.start()
  assert.deepEqual(await log.groups(), [b])
  for (let i = 0; i < 10; i++) await log.write('received', { group: a, received: Date.now() })
  assert.deepEqual(await log.groups(), [a, b])
  assert.deepEqual((await log.query()).map(r => r.group), Array(10).fill(a))
  assert.deepEqual((await log.query({ group: b })).map(r => r.group), Array(10).fill(b))
  const earlier = await log.query({ ...all, search: b })
  assert.equal(earlier.length, 12)
  assert.equal((await log.query({ ...all, search: '已收到', to: earlier[0].time })).length, 12)
  assert.equal((await log.query({ ...all, search: '外掛', from: earlier[0].time + 1 })).length, 10)
  assert.deepEqual(await log.query({ search: '查不到' }), [])
  t.mock.method(fs, 'open', async () => { throw new Error('access denied') })
  await assert.rejects(log.query(), /日誌讀取失敗/)
})

test('日誌寫到半行後換行續寫，保留原檔及其他紀錄，殘缺的 UTF-8 和 JSON 只跳過該行', async t => {
  const root = await sandbox(t)
  const log = new Journal(root)
  await log.start()
  await log.write('received', { group: a })
  const path = logPath(root, (await history(root))[0])
  const append = fs.appendFile
  const partial = t.mock.method(fs, 'appendFile', async (file, text) => {
    const bytes = Buffer.from(text)
    await append(file, bytes.subarray(0, bytes.indexOf('接收') + 1))
    throw new Error('disk full')
  })
  await log.write('received', { group: c })
  assert.equal(log.missing.length, 1)
  partial.mock.restore()
  const before = await fs.readFile(path)
  await log.write('received', { group: b })
  const after = await fs.readFile(path)
  assert.deepEqual(after.subarray(0, before.length), before)
  assert.equal(after[before.length], 10)
  assert.deepEqual(log.missing, [])
  await fs.appendFile(path, '{"time":')
  assert.deepEqual((await log.query()).map(row => row.stage), ['接收', '寫入', '接收', '啟動'])
  assert.deepEqual((await log.query({ ...all, search: '接收' })).map(row => row.group), [b, a])
  assert.deepEqual(await log.groups(), [a, b])
})

test('寫入失敗時保留最近 10 筆，跨重載不遺失。恢復後只補記缺漏及當前事件', async t => {
  const root = await sandbox(t)
  const log = new Journal(root)
  await log.start()
  await log.write('received', { group: b })
  const old = await log.query({ group: b })
  const blocked = t.mock.method(fs, 'appendFile', async () => { throw new Error('disk full') })
  for (let i = 0; i < 14; ++i) await log.write('accepted', { group: i % 2 ? b : a, count: i + 1 })
  const reopened = new Journal(root)
  await reopened.start()
  assert.equal(reopened.missing.length, 10)
  assert.deepEqual(reopened.missing.map(row => row.count), [14, 13, 12, 11, 10, 9, 8, 7, 6, 5])
  assert.deepEqual([...new Set(reopened.missing.map(row => row.group))], [b, a])
  assert.deepEqual(await reopened.query({ group: b }), old)
  blocked.mock.restore()
  await reopened.write('received', { group: a })
  assert.deepEqual(reopened.missing, [])
  assert.deepEqual((await reopened.query(all)).map(r => r.stage), ['接收', '寫入', '接收', '啟動'])
  assert.deepEqual(await reopened.query({ group: b }), old)
})

test('合併與錯誤只記群號、接收時間、筆數及固定摘要，跨 UTF-8 分塊仍可讀', async t => {
  const root = await sandbox(t)
  const log = new Journal(root)
  await log.start()
  const meta = {
    group: a, received: Date.now(), count: 3,
    text: '模擬聊天原文', media: '圖片檔案內容', secret: '測試密鑰',
    code: '88888888', reply: '回覆原文', error: '原始例外', detail: '私人摘要',
  }
  for (const prefix of ['-', '!']) {
    for (const kind of ['received', 'accepted']) await log.write(kind, { ...meta, prefix })
  }
  for (const kind of ['failed', 'unknown']) await log.write(kind, { ...meta, prefix: '!' })
  const rows = await log.query({ group: a })
  assert.deepEqual(rows.map(r => r.result), ['結果不明', '發送失敗', '宿主已受理', '外掛已收到', '宿主已受理', '外掛已收到'])
  assert.equal((await log.query({ search: '共合併 3 筆' })).length, 6)
  assert.equal((await log.query({ search: '自動回覆' })).length, 4)
  assert.equal((await log.query({ search: '自動發碼' })).length, 2)
  assert.ok(rows.every(row => row.group === a && row.received === meta.received && row.count === 3))
  const path = logPath(root, (await history(root))[0])
  const text = await fs.readFile(path, 'utf8')
  assert.doesNotMatch(text, /模擬聊天原文|圖片檔案內容|測試密鑰|88888888|回覆原文|原始例外|私人摘要/)
  await fs.appendFile(path, text.repeat(200))
  assert.equal((await log.query(all)).length, 7 * 201)
  assert.equal((await log.query({ group: a })).length, 10)
  await log.write('loaded', { count: 0 })
  assert.equal((await log.query())[0].result, '已載入 0 筆')
})
