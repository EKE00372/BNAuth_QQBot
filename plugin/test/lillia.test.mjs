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
  assert.deepEqual(messages.map(m => m.text), ['新帳號'])
  assert.deepEqual(connections, [
    { account: '', online: false }, { account: '10001', online: true },
    { account: '10001', online: false }, { account: '10001', online: true },
    { account: '10003', online: true },
  ])
  await second.emit('guild-member-removed', { user: { id: '10001' } })
  await second.emit('guild-member-removed', { user: { id: '10003' } })
  await second.emit('guild-added')
  assert.equal(receiver.refresh.mock.callCount(), 2)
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
  await bot.receive('排除整群', { guildId: '99999' })
  restricted = false
  app.ctx.emit('plugins/changed', 'entry')
  assert.equal(receiver.scope.mock.callCount(), 1)
  assert.equal(host.allowed('99999'), true)
  await bot.receive('排除部分成員', { guildId: '99999', userId: 'blocked' })
  await bot.receive('恢復監看', { guildId: '99999' })
  assert.deepEqual(messages.map(m => m.text), ['恢復監看'])
  close()
  clear()
})
