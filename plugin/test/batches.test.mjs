import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Batches, isRequest } from '../lib/unattended/batches.js'

// 僅測試一般文字，沒有宿主、收發或資料表。
test('原始文字不做裁切。附加空白、混合媒體、引用及提及均不符合', () => {
  const samples = new Set(['-A','-B','!測試'])
  const matches = (text, plain = true) => isRequest({ text, id:'1', plain, sender:'2', self:false }) && samples.has(text)
  for (const valid of samples) assert.ok(matches(valid))
  for (const text of ['-a','-A-B','-A\n-B','-A\n','-A ',' -A','- A','-A\t','-A　']) {
    assert.equal(matches(text),false)
  }
  assert.equal(matches('-A',false),false)
})

test('同群同前綴合併並保留順序，讀圖期間可追加請求，從實際送出起等 2 秒', () => {
  const q = new Batches()
  q.add('甲','!日安','小明',200)
  const batch = q.first
  q.add('乙','!晚安','小華',250)
  q.add('甲','!日安','小明',300)
  q.add('甲','!日安','小華',350)
  q.add('甲','!午安','小明',400)
  assert.equal(q.first,batch)
  assert.deepEqual([...batch.lines.keys()], ['!日安','!午安'])
  assert.deepEqual(batch.lines.get('!日安'),{people:new Set(['小明','小華']),count:3,received:200})
  q.finish(batch,500)
  q.add('甲','!早安','小明',550)
  assert.equal(q.first.group,'乙')
  assert.equal(q.wait(2499),1)
  assert.equal(q.wait(2500),0)
  q.finish(q.first,2500)
  assert.equal(q.first.group,'甲')
  assert.equal(q.wait(4499),1)
})

test('取消單群不影響其他群的間隔，清空後不再取出任何舊資料', () => {
  const q = new Batches()
  q.add('丙','!日安','小明',0)
  q.finish(q.first,0)
  q.add('甲','!日安','小明',20)
  q.add('甲','-A','小明',30)
  q.add('乙','!午安','小華',40)
  q.add('乙','-B','小華',50)
  q.remove('甲')
  assert.equal(q.wait(1000),1000)
  assert.equal(q.first.group,'乙')
  q.clear('!')
  assert.equal(q.first.group,'乙')
  assert.equal(q.first.prefix,'-')
  q.clear()
  assert.equal(q.first,undefined)
})
