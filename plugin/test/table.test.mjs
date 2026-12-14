import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Table, inspectTable } from '../lib/authenticator/table.js'
import { rows, table } from './fixtures/tables.mjs'

test('缺檔、補檔、重讀失敗、修復、清空。失敗後停用舊表，重複點擊只讀一次', async () => {
  const data = new Table('alias.json')
  await data.load(async () => { throw Object.assign(Error(), {code:'ENOENT'}) })
  assert.equal(data.state.path,'alias.json')
  assert.match(data.state.errors[0],/找不到/)
  assert.equal(data.state.last,undefined)
  let calls = 0
  const load = () => data.load(async () => { ++calls; return table(rows(15),20) })
  await Promise.all([load(),load()])
  assert.equal(calls,1)
  assert.equal(data.state.last.count,15)
  const first = data.state.last
  for (const read of [async () => {throw Error('讀取錯誤')}, async ()=>' ', async ()=>'{', async ()=>table([{}])]) {
    const task = data.load(read)
    assert.equal(data.state.status,'loading')
    assert.equal(data.correctedTime(0),undefined)
    await task
    assert.equal(data.state.status,'error')
    assert.deepEqual(data.state.last,first)
    assert.equal(data.state.errors.at(-1),'修復後請按「重新載入」。')
    assert.equal(data.correctedTime(0),undefined)
  }
  for (const n of [14,0]) {
    await data.load(async () => table(rows(n)))
    assert.equal(data.state.status,'ready')
    assert.equal(data.state.last.count,n)
    assert.deepEqual(data.state.errors,[])
  }
})

test('一次指出校時及欄位錯誤、所有重複筆次且不洩露原文。同名、不同大小寫別名可用', () => {
  const list = rows(6)
  list[0].alias = 'abc'
  list[1].alias = 'ABC'
  assert.equal(inspectTable(table(list)).summary.count,6)
  list[2].alias = '-abc'
  list[3].secret = list[0].secret.toUpperCase()
  list[4] = { name:'  ', alias:'', secret:'invalid' }
  list[5] = { name:3, alias:'-' }
  const result = inspectTable(table(list,0.5))
  assert.equal(result.summary,undefined)
  const output = result.errors.join('\n')
  for (const reason of ['校時偏移無效','第 1、3 筆別名','第 1、4 筆密鑰','第 5 筆名稱','第 5 筆別名','第 5 筆密鑰','第 6 筆名稱','第 6 筆別名','第 6 筆密鑰']) {
    assert.ok(output.includes(reason),output)
  }
  assert.ok(!output.includes(list[0].secret))
  assert.ok(!output.includes('invalid'))
  assert.ok(inspectTable(table([{...rows(1)[0], alias:'  '}])).errors.length)
  assert.ok(inspectTable(table([{...rows(1)[0], alias:'甲　乙'}])).errors.length)
  assert.ok(inspectTable(table([{...rows(1)[0], extra:'unused'}])).errors.length)
})

test('校時必填。正負與零偏移隨表替換，恢復時再讀系統時間，失敗或停用後不沿用', async t => {
  const data = new Table('alias.json')
  t.mock.timers.enable({apis:['Date'],now:10000})
  for (const offset of [0,-250,500]) {
    await data.load(async () => table([],offset))
    assert.equal(data.correctedTime(),Date.now()+offset)
    t.mock.timers.tick(50000)
    assert.equal(data.correctedTime(),Date.now()+offset)
  }
  for (const bad of ['{"authenticators":[]}', '{"service_time_sync":{"battlenet":{}},"authenticators":[]}',table([],'1'),table([],1.5)]) {
    await data.load(async () => bad)
    assert.equal(data.correctedTime(),undefined)
    assert.match(data.state.errors[0], /校時/)
  }
  const pending = Promise.withResolvers()
  const task = data.load(() => pending.promise)
  data.dispose()
  pending.resolve(table(rows(1),50))
  await task
  assert.equal(data.correctedTime(),undefined)
  assert.equal(data.has('-測試1'),false)
})

test('RFC 6238 附錄 B 六組 SHA-1 範例、補零、跨週期及資料表釋放', async () => {
  const data = new Table('alias.json')
  const sample = { name:'例', alias:'-A', secret: Buffer.from('12345678901234567890').toString('hex') }
  await data.load(async () => table([sample]))
  for (const [seconds, expected] of [
    [59,'94287082'], [1111111109,'07081804'], [1111111111,'14050471'],
    [1234567890,'89005924'], [2000000000,'69279037'], [20000000000,'65353130'],
  ]) assert.equal(data.code('-A', data.cycle(seconds * 1000)), expected)
  for (const text of ['--A','-a','A']) assert.equal(data.code(text),undefined)
  assert.equal(JSON.stringify(data.state).includes(sample.secret),false)
  for (const offset of [250, -250]) {
    await data.load(async () => table([{ ...sample, alias:'A' }],offset))
    const last = data.cycle(1111111110000 - offset - 1), next = data.cycle(1111111110000 - offset)
    assert.equal(last.seconds, 1)
    assert.equal(next.seconds, 30)
    assert.equal(data.code('-A', last),'07081804')
    assert.equal(data.code('-A', next),'14050471')
  }
  const loading = data.load(async () => '{')
  assert.equal(data.code('-A'),undefined)
  await loading
  assert.equal(data.has('-A'),false)
  await data.load(async () => table([sample]))
  await data.load(async () => table([]))
  assert.equal(data.has('-A'),false)
  await data.load(async () => table([sample]))
  data.dispose()
  assert.equal(data.code('-A'),undefined)
})
