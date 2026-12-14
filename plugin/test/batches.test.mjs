import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Batches, isRequest } from '../lib/unattended/batches.js'

// 僅測試一般文字，沒有宿主、收發或資料表。
test('原始文字不做裁切。附加空白、混合媒體、引用及提及均不符合', () => {
  const samples = new Set(['-A','-B'])
  const matches = (text, plain = true) => isRequest({ text, id:'1', plain, sender:'2', self:false }) && samples.has(text)
  for (const valid of samples) assert.ok(matches(valid))
  for (const text of ['-a','-A-B','-A\n-B','-A\n','-A ',' -A','- A','-A\t','-A　']) {
    assert.equal(matches(text),false)
  }
  assert.equal(matches('-A',false),false)
})

test('同群相同文字合併收件人，不同文字分行。跨群共用 2 秒，取出後不重送', () => {
  const q = new Batches()
  q.add('丙','晚安','甲')
  assert.equal(q.take(0).group,'丙')
  q.add('甲','日安','小明',200)
  q.add('乙','晚安','小華')
  q.add('甲','日安','小明')
  q.add('甲','日安','小華')
  q.add('甲','午安','小明')
  assert.equal(q.take(1999),undefined)
  assert.deepEqual(q.take(2000),{ group:'甲', count:4, received:200, lines:[
    {text:'日安',people:['小明','小華']},{text:'午安',people:['小明']}
  ]})
  q.add('甲','早安','小明')
  assert.equal(q.take(3999),undefined)
  assert.equal(q.take(4000).group,'乙')
  assert.equal(q.take(6000).group,'甲')
  assert.equal(q.take(8000),undefined)
})

test('取消單群不影響其他群的間隔，清空後不再取出任何舊資料', () => {
  const q = new Batches()
  q.add('丙','日安','小明')
  q.take(0)
  q.add('甲','日安','小明')
  q.add('乙','午安','小華')
  q.remove('甲')
  assert.equal(q.take(1000),undefined)
  assert.equal(q.take(2000).group,'乙')
  q.add('甲','晚安','小華')
  q.clear()
  assert.equal(q.take(4000),undefined)
})
