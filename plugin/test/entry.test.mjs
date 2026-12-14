import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createTestApp } from '@luckylillia-dev/plugin-sdk/testing'
import { spawnSync } from 'node:child_process'
import { botTitle } from '../lib/contracts.js'
import { lock } from '../lib/bot/lock.js'
import { sandbox } from './fixtures/files.mjs'

const id = () => randomBytes(16).toString('hex')
const entry = 'lib/index.js'

test('兩個實例同時啟用只有一個成功。持有者停用或結束程序後可重開', async t => {
  const dir = await sandbox(t)
  const results = await Promise.allSettled([lock(dir), lock(dir)])
  const accepted = results.filter(s => s.status === 'fulfilled')
  for (const result of accepted) await result.value()
  assert.equal(accepted.length, 1)
  assert.match(results.find(s => s.status === 'rejected').reason.message, /BNAuth QQBot 已在其他實例運行。/)
  const child = spawnSync(process.execPath, ['--input-type=module','-e',
    'import { lock } from "./lib/bot/lock.js"; await lock(process.argv[1]); process.exit(0)',dir],
    {windowsHide:true, encoding:'utf8'})
  assert.equal(child.status, 0, child.stderr)
  if (process.platform === 'win32') await (await lock(dir))()
})

test('SDK 載入入口，後台單開、重連、離開、重開及實例間讀回選群', async t => {
  // 複製後的入口仍需從 plugin/node_modules 載入宿主 SDK。
  const root = resolve('.build')
  await mkdir(root, { recursive: true })
  const dir = await sandbox(t, root)
  const dest = join(dir, 'plugin', entry)
  await mkdir(dirname(dest), {recursive:true})
  await copyFile(entry, dest)
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const plugin = await import(pathToFileURL(dest).href)
  assert.equal(pkg.name, 'bnauth-qqbot')
  assert.equal(pkg.llbot.title, botTitle)
  assert.deepEqual(plugin.inject, pkg.llbot.service.required)

  const sdk = await createTestApp()
  const stops = []
  let page
  const ctx = {
    bots: sdk.ctx.bots, on: sdk.ctx.on.bind(sdk.ctx),
    effect(make) { stops.push(make()) },
    webuiServer: {
      route(prefix, value) { assert.equal(prefix, '/api/bnauth-qqbot'); page = value }
    },
  }
  const request = (pageId, op, data) => page.fetch(new Request('http://localhost/api/bnauth-qqbot/' + op, {
    method: 'POST', body: data === undefined ? undefined : JSON.stringify(data),
    headers:{ 'x-qqbot-page':pageId },
  }))
  t.after(async () => {
    for (const stop of stops) await stop()
    await sdk.dispose()
  })
  await plugin.apply(ctx)
  await assert.rejects(plugin.apply(ctx), /BNAuth QQBot 已在其他實例運行/)
  const first = id(), other = id()
  const read = async token => {
    const stream = await request(token, 'watch')
    assert.equal(stream.status,200)
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader()
    const data = JSON.parse((await reader.read()).value)
    assert.equal(data.notice.state.version, pkg.version)
    assert.equal(data.notice.state.table.path, join(dir,'alias.json'))
    return { reader, state: data.notice.state }
  }
  const { reader, state } = await read(first)
  const empty = { replies: [], codes: [] }
  const groups = { replies: ['2','10'], codes: ['2'] }
  assert.deepEqual(state.active, empty)
  assert.equal(state.qq,'offline')
  for (const route of ['watch','apply','refresh','groups','reload','logs','rules','images','replies','close']) {
    assert.equal((await request(other,route,[])).status,409)
  }
  assert.equal((await readdir(dir)).includes('config.json'),false)
  assert.equal(state.replies.count, 0)
  const rules = [{ enabled: false, command: '集合', reply: '  週五集合 🌙\n' }]
  const field = async (op, body) => (await (await request(first, op, body)).json()).data
  assert.deepEqual(await field('rules', null), [])
  assert.deepEqual(await field('images', null), [])
  assert.equal((await request(first, 'replies', { rules: [null] })).status, 400)
  assert.equal((await request(first, 'replies', { rules: [{ ...rules[0], enabled: 0 }] })).status, 400)
  assert.equal((await field('replies', { rules: [...rules,...rules] }))[0].field, 'command')
  assert.equal((await readdir(dir)).includes('replies.json'), false)
  assert.deepEqual(await field('replies', { rules }), [])
  assert.deepEqual(await field('rules', null), [{ ...rules[0], command: '!集合' }])
  assert.equal((await request(first,'apply',{ replies:['10','2'], codes:['2'] })).status,200)
  await reader.cancel()
  assert.equal((await request(other,'watch')).status,409)
  assert.deepEqual((await read(first)).state.saved,groups)
  await request(first,'close')
  assert.deepEqual((await read(other)).state.active,groups)
  assert.equal((await request(first,'apply',empty)).status,409)
  await stops.pop()()
  assert.equal((await request(other,'logs',{})).status,404)
  await plugin.apply(ctx)
  const reopened = (await read(first)).state
  assert.deepEqual(reopened.saved,groups)
  assert.equal(reopened.replies.count, 1)
  assert.deepEqual(await field('rules', null), [{ ...rules[0], command: '!集合' }])
  assert.deepEqual(await field('replies', { rules: [] }), [])
  assert.equal((await request(first,'apply',empty)).status,200)
  await stops.pop()()
  assert.equal(await readFile(join(dir,'config.json'),'utf8'),JSON.stringify(empty))
  assert.equal(await readFile(join(dir,'replies.json'),'utf8'),'[]')
  const files = await readdir(join(dir,'logs'))
  assert.equal(files.length,1)
  const text = await readFile(join(dir,'logs',files[0]),'utf8')
  assert.equal(text.match(/已啟動/g).length,1)
  assert.doesNotMatch(text, /集合|🌙/)
})
