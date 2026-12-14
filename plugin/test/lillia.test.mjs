import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTestApp } from '@luckylillia-dev/plugin-sdk/testing'
import { Status } from '@satorijs/protocol'
import { createHost } from '../lib/bot/lillia.js'

async function setup(t) {
  const app = await createTestApp()
  const host = createHost(app.ctx)
  const messages = [], connections = []
  const receiver = {
    connection: value => connections.push(value),
    watches: () => true,
    message: value => messages.push(value),
    refresh: t.mock.fn(),
    scope: t.mock.fn(),
  }
  t.after(() => app.dispose())
  return { app, host, receiver, messages, connections }
}

test('SDK 旁路可收到被前置外掛消費的群訊息，只取顯示文字和媒體標記', async t => {
  const { app, host, receiver, messages } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  const other = app.bot({ platform: 'qq', selfId: '10001' })
  const consumed = t.mock.fn()
  app.ctx.on('bot/message', consumed)
  const close = host.subscribe(receiver)
  const group = { guildId: '99999', userId: '10002', name: '小華' }
  await bot.receive('私訊')
  await other.receive('不同平台', group)
  await bot.emit('message-deleted', { guild: { id: group.guildId } })
  await bot.receive('😀<img src="no-fetch"/>中<file name="private"/><audio src="no-fetch"/>尾', {
    ...group, event: { timestamp: 1234567890, member: { nick: '群名片' } },
  })
  assert.equal(consumed.mock.callCount(), 3)
  assert.deepEqual(messages, [{
    account: '10001', group: '99999', id: 'message-3', nickname: '群名片',
    sender: '10002', plain: false,
    text: '😀[圖片]中[檔案][語音]尾', time: 1234567890, self: false,
  }])
  await bot.receive('自己的訊息', { ...group, userId: '10001' })
  assert.equal(messages.at(-1).self, true)
  await bot.receive('', { ...group, event: { message: { content: 'A' } } })
  await bot.receive('', { ...group, event: { message: { id: '', content: 'B' } } })
  assert.deepEqual(messages.slice(-2).map(m => [m.id, m.text]), [[undefined, 'A'], ['', 'B']])
  close()
  await bot.receive('不再監看', group)
  assert.equal(messages.length, 4)
  assert.deepEqual(bot.sent, [])
})

test('SDK 未追蹤群不展開訊息，開始追蹤後用原訂閱收訊', async t => {
  const { app, host, receiver, messages } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  let tracked = '100000'
  receiver.watches = t.mock.fn(id => id === tracked)
  const close = host.subscribe(receiver)
  let reads = 0
  const session = { bot, selfId: '10001', guildId: '99999', type: 'message-created',
    event: {}, content: '測試', get elements() { ++reads; return [] } }
  await app.ctx.parallel('bot/session', session)
  assert.equal(receiver.watches.mock.callCount(), 1)
  assert.equal(reads, 0)
  assert.deepEqual(messages, [])
  tracked = session.guildId
  await bot.receive('測試', { guildId: tracked })
  assert.equal(messages[0].text, '測試')
  close()
})

test('SDK 保留指令原文，首尾換行、混合元素及兩種引用均不能當成純文字', async t => {
  const { app, host, receiver, messages } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  const close = host.subscribe(receiver)
  const group = { guildId: '99999', userId: '10002' }
  await bot.receive('-A&amp;&lt;B&gt;', group)
  assert.equal(messages.at(-1).text, '-A&<B>')
  assert.equal(messages.at(-1).plain, true)
  for (const input of ['-A\n', '\r\n-A', '<quote id="1"/>-A', '-A<img src="x"/>', '<at id="10001"/>-A']) {
    await bot.receive(input, group)
    assert.equal(messages.at(-1).plain, false, input)
  }
  await bot.receive('', { ...group, event: { message: { id: 'm', content: '-A', quote: { id: '1' } } } })
  assert.equal(messages.at(-1).text, '-A')
  assert.equal(messages.at(-1).plain, false)
  close()
})

test('SDK 合併多行、逐人提及，只送一則，文字中的標記不會變成額外提及', async t => {
  const { app, host, receiver } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  const close = host.subscribe(receiver)
  const result = await host.send('10001', '99999', [
    { parts: ['甲 <at/> & 乙'], people: ['10002', '10003'] },
    { parts: ['丙'], people: ['10002'] },
  ])
  assert.equal(result, 'accepted')
  assert.deepEqual(bot.sent, [{
    channelId: '99999',
    content: '甲 &lt;at/&gt; &amp; 乙 <at id="10002"/> <at id="10003"/>\n丙 <at id="10002"/>',
  }])
  close()
})

test('SDK 圖文交錯和純圖片合併送出，保留動圖、排版與各自提及', async t => {
  const { app, host, receiver } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  const close = host.subscribe(receiver)
  // 1 × 1 黑白兩影格，前後放入不屬於圖片的位元組。
  const gif = 'R0lGODlhAQABAIAAAAAAAP///yH5BAAUAAAALAAAAAABAAEAAAICRAEAIfkEABQAAAAsAAAAAAEAAQAAAgJMAQA7'
  const bytes = new Uint8Array([0, ...Buffer.from(gif, 'base64'), 0]).subarray(1, -1)
  const image = { bytes, mime: 'image/gif' }
  const text = '  指南 🐤\nhttps://example.test/ '
  const result = await host.send('10001', '99999', [
    { parts: [text, image, '\n集合  '], people: ['10002'] },
    { parts: [image], people: ['10003'] },
  ])
  assert.equal(result, 'accepted')
  const tag = '<img src="data:image/gif;base64,' + gif + '"/>'
  assert.deepEqual(bot.sent, [{
    channelId: '99999',
    content: text + tag + '\n集合   <at id="10002"/>\n' + tag + ' <at id="10003"/>',
  }])
  close()
})

test('SDK 發送失敗、等候回傳逾時及沒有回執時不重送', async t => {
  const { app, host, receiver } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  const close = host.subscribe(receiver)
  const send = () => host.send('10001', '99999', [{ parts: ['甲'], people: ['10002'] }])
  const cancel = app.ctx.on('bot/before-send', async () => [])
  assert.equal(await send(), 'unknown')
  assert.deepEqual(bot.sent, [])
  cancel()
  for (const [message, expected] of [['当前处于被禁言状态', 'failed'], ['waitForSelfEcho timeout', 'unknown'], ['Command timed out', 'unknown']]) {
    bot.sendMessage = t.mock.fn(async () => { throw new Error(message) })
    assert.equal(await send(), expected)
    assert.equal(bot.sendMessage.mock.callCount(), 1)
  }
  close()
})

test('SDK 群列表讀完所有分頁才交付，第二頁失敗或換號時放棄整批', async t => {
  const { app, host, receiver } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  const close = host.subscribe(receiver)
  const first = { data: [{ id: '100000', name: '乙', avatar: 'https://example.test/g' }], next: 'page2' }
  const second = { data: [{ id: '99999' }] }
  const pages = []
  bot.getGuildList = async next => {
    pages.push(next)
    return next ? second : first
  }
  const signal = new AbortController().signal
  assert.deepEqual(await host.groups('10001', signal), [...first.data, ...second.data])
  assert.deepEqual(pages, [undefined, 'page2'])
  bot.getGuildList = async next => {
    if (next) throw new Error('中斷')
    return first
  }
  await assert.rejects(host.groups('10001', signal), /中斷/)
  const pending = Promise.withResolvers()
  bot.getGuildList = t.mock.fn(() => pending.promise)
  const request = host.groups('10001', signal)
  app.bot({ platform: 'ntqq', selfId: '10003' })
  pending.resolve(first)
  await assert.rejects(request)
  assert.equal(bot.getGuildList.mock.callCount(), 1)
  close()
})

test('SDK 上下線、換號及入退群事件只處理當前帳號，重載後不累積監聽', async t => {
  const { app, host, receiver, connections, messages } = await setup(t)
  for (let i = 0; i < 10; ++i) host.subscribe(receiver)()
  connections.length = 0
  const close = host.subscribe(receiver)
  const first = app.bot({ platform: 'ntqq', selfId: '10001' })
  first.status = Status.RECONNECT
  await app.ctx.parallel('bot/status', first)
  first.status = Status.ONLINE
  await app.ctx.parallel('bot/status', first)
  const second = app.bot({ platform: 'ntqq', selfId: '10003' })
  await first.receive('舊帳號', { guildId: '99999' })
  await second.receive('新帳號', { guildId: '99999' })
  const lines = [{ parts: ['甲'], people: ['10002'] }]
  assert.equal(await host.send('10001', '99999', lines), 'failed')
  assert.equal(await host.send('10003', 'private:10002', lines), 'failed')
  assert.deepEqual(first.sent, [])
  assert.deepEqual(second.sent, [])
  assert.deepEqual(messages.map(m => m.text), ['新帳號'])
  assert.deepEqual(connections, [
    { account: '', online: false }, { account: '10001', online: true },
    { account: '10001', online: false }, { account: '10001', online: true },
    { account: '10003', online: true },
  ])
  const guild = { id: '99999' }
  await second.emit('guild-member-removed', { guild, user: { id: '10001' } })
  await second.emit('guild-member-removed', { guild, user: { id: '10003' } })
  await second.emit('guild-added', { guild })
  await second.emit('guild-member-added', { guild, user: { id: '10003' } })
  await second.emit('guild-updated', { guild })
  assert.deepEqual(receiver.refresh.mock.calls.map(call => call.arguments[0]), [
    { group: guild.id, joined: false }, { group: guild.id, joined: true },
    { group: guild.id, joined: true }, undefined,
  ])
  assert.equal(messages.length, 1)
  close()
})

test('SDK 以宿主範圍判定整群限制，部分成員排除只影響實際派送', async t => {
  const { app, host, receiver, messages } = await setup(t)
  const bot = app.bot({ platform: 'ntqq', selfId: '10001' })
  let restricted = true
  const clear = app.ctx.bots.usePolicy({
    owner: () => 'entry',
    accepts: (_, place) => !(restricted && place.guildId === '99999') && place.userId !== 'blocked',
    rank: () => undefined,
    failed: (_, error) => { throw error },
  })
  const close = host.subscribe(receiver)
  assert.equal(host.allowed('99999'), false)
  assert.equal(host.allowed('100000'), true)
  const send = () => host.send('10001', '99999', [
    { parts: ['甲'], people: ['blocked'] },
    { parts: ['乙'], people: ['blocked', '10002'] },
  ])
  assert.equal(await send(), 'failed')
  assert.deepEqual(bot.sent, [])
  await bot.receive('排除整群', { guildId: '99999' })
  app.ctx.emit('plugins/changed')
  app.ctx.emit('plugins/changed', 'other')
  assert.equal(receiver.scope.mock.callCount(), 0)
  restricted = false
  app.ctx.emit('plugins/changed', 'entry')
  assert.equal(receiver.scope.mock.callCount(), 1)
  assert.equal(host.allowed('99999'), true)
  await bot.receive('排除部分成員', { guildId: '99999', userId: 'blocked' })
  await bot.receive('恢復監看', { guildId: '99999' })
  assert.deepEqual(messages.map(m => m.text), ['恢復監看'])
  assert.equal(await send(), 'accepted')
  assert.deepEqual(bot.sent, [{ channelId: '99999', content: '乙 <at id="10002"/>' }])
  close()
  clear()
})
