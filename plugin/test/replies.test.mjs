import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { ReplyStore } from '../lib/bot/files.js'
import { validateRules } from '../lib/unattended/replies.js'
import { sandbox, animatedGif } from './fixtures/files.mjs'

const rule = (command, reply = '集合') => ({ command, reply, enabled: true })

test('自動補 !，區分大小寫，重複、空白及無效圖片標記提示對應欄位', () => {
  const issues = validateRules([rule('go'), rule('!Go'), rule('!go'), rule('!'), rule('', '\n　')])
  assert.deepEqual(issues.map(item => [item.index, item.field]),
    [[0, 'command'], [2, 'command'], [3, 'command'], [4, 'command'], [4, 'reply']])
  for (const command of ['A ', ' A', 'A　B', 'A\nB']) {
    assert.equal(validateRules([rule(command)])[0].field, 'command')
  }
  for (const reply of ['[圖片:bad', '[圖片:]', '[圖片:目錄/圖.png]', '[圖片:..\\圖.gif]',
    '[圖片:C:圖.png]', '[圖片:https://example.com/圖.png]', '[圖片:檔.txt]']) {
    assert.equal(validateRules([rule('A', reply)])[0].field, 'reply')
  }
})

test('圖文交錯及純圖片保留原檔和順序，缺圖阻止套用，同名替換立即生效', async t => {
  const root = await sandbox(t)
  const store = new ReplyStore(root)
  const path = join(root, 'replies.json'), images = join(root, 'images')
  assert.deepEqual(await store.images(), [])
  assert.deepEqual(await store.render('  集合\n'), ['  集合\n'])
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  const jpg = Buffer.from('/9j/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAJgABAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAAPwA//9k=', 'base64')
  const gif = Buffer.from(animatedGif, 'base64')
  await fs.mkdir(images)
  await fs.mkdir(join(images, '非圖片.png'))
  await fs.writeFile(join(images, '圖.png'), png)
  await fs.writeFile(join(images, 'A.JPG'), jpg)
  await fs.writeFile(join(images, 'B.jpeg'), jpg)
  await fs.writeFile(join(images, '略過.txt'), '略過')
  assert.deepEqual(await store.images(), ['A.JPG', 'B.jpeg', '圖.png'])
  const mixed = '  頭 [圖片:圖.png]\n[圖片:A.JPG][圖片:B.jpeg] 尾 '
  const only = '[圖片:集合.gif]'
  const rules = [rule('!混合', mixed), rule('!動圖', only)]
  const [issue] = await store.save(rules)
  assert.equal(issue.index, 1)
  assert.equal(issue.field, 'reply')
  assert.match(issue.message, /集合\.gif/)
  await assert.rejects(fs.access(path), { code: 'ENOENT' })
  const file = join(images, '集合.gif')
  await fs.writeFile(file, gif)
  assert.deepEqual(await store.save(rules), [])
  assert.deepEqual(JSON.parse(await fs.readFile(path, 'utf8')), rules)
  const photo = { bytes: jpg, mime: 'image/jpeg' }
  assert.deepEqual(await store.render(mixed), ['  頭 ', { bytes: png, mime: 'image/png' }, '\n', photo, photo, ' 尾 '])
  assert.deepEqual(await store.render(only), [{ bytes: gif, mime: 'image/gif' }])
  const replacement = Buffer.from(gif)
  replacement[13] = 255
  await fs.writeFile(file, replacement)
  assert.deepEqual(await store.render(only), [{ bytes: replacement, mime: 'image/gif' }])
  await fs.unlink(file)
  assert.deepEqual(await store.read(), rules)
  await assert.rejects(store.render('頭' + only + '尾'))
  const disabled = [{ ...rules[1], enabled: false }]
  const scan = t.mock.method(store, 'images')
  assert.deepEqual(await store.save(disabled), [])
  assert.equal(scan.mock.callCount(), 0)
  assert.deepEqual(await store.save(rules), [issue])
  assert.deepEqual(await store.read(), disabled)
})

test('images 連接至其他目錄時不列出或送出外部檔案', async t => {
  const root = await sandbox(t)
  const store = new ReplyStore(root)
  const images = join(root, 'images')
  const other = join(root, 'other')
  await fs.mkdir(other)
  await fs.writeFile(join(other, '圖.png'), '外部檔案')
  await fs.symlink(other, images, 'junction')
  assert.deepEqual(await store.images(), [])
  await assert.rejects(store.render('[圖片:圖.png]'))
})
