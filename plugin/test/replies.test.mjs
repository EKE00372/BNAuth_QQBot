import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ReplyStore } from '../lib/bot/files.js'
import { validateRules } from '../lib/unattended/replies.js'

async function sandbox(t) {
  const dir = await fs.mkdtempDisposable(join(tmpdir(), 'qqbot-replies-'))
  t.after(() => dir.remove())
  return { store: new ReplyStore(dir.path), root: dir.path,
    path: join(dir.path, 'replies.json'), images: join(dir.path, 'images') }
}

const rule = (command, reply = '  https://xxxx.com 🌟\n12.2PTR 測試指南  ') => ({ command, reply })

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

test('缺檔不建立，批次保存、失敗重試、重開讀回及未變更不重寫', async t => {
  const { store, root, path } = await sandbox(t)
  assert.deepEqual(await store.read(), [])
  assert.deepEqual(await store.images(), [])
  await store.save([])
  assert.deepEqual(await fs.readdir(root), [])
  const saved = [rule('!測試'), rule('!Go', '集合')]
  const saving = store.save([rule('測試'), saved[1]])
  assert.deepEqual(await store.read(), saved)
  assert.deepEqual(await saving, [])
  assert.deepEqual(JSON.parse(await fs.readFile(path, 'utf8')), saved)
  assert.deepEqual(await store.render(saved[0].reply), [saved[0].reply])
  const locked = t.mock.method(fs, 'rename', async () => { throw new Error('locked') })
  const draft = [rule('!Go', '已到')]
  await assert.rejects(store.save(draft), /套用失敗，請重試/)
  assert.deepEqual(await store.read(), saved)
  assert.deepEqual(await fs.readdir(root), ['replies.json'])
  locked.mock.restore()
  const writes = t.mock.method(fs, 'writeFile')
  await store.save(draft)
  await store.save([rule('Go', '已到')])
  assert.equal(writes.mock.callCount(), 1)
  assert.deepEqual(await new ReplyStore(root).read(), draft)
  await store.save([])
  assert.deepEqual(await new ReplyStore(root).read(), [])
})

test('讀檔拒絕無效 UTF-8、格式及重複指令，套用不覆寫損毀檔', async t => {
  const { store, path } = await sandbox(t)
  for (const value of [Buffer.from([0xff]), '[', '{}', '[null]', '[{"command":1,"reply":""}]',
    JSON.stringify([rule('A'), rule('!A')]), JSON.stringify([rule('A', '  ')])]) {
    await fs.writeFile(path, value)
    await assert.rejects(store.read(), /自動回覆檔損毀/)
    await assert.rejects(store.save([rule('B')]), /自動回覆檔損毀/)
    assert.deepEqual(await fs.readFile(path), Buffer.from(value))
  }
  await fs.writeFile(path, JSON.stringify([rule('A')]))
  assert.deepEqual(await store.read(), [rule('!A')])
})

test('圖文交錯及純圖片保留原檔和順序，缺圖阻止套用，同名替換立即生效', async t => {
  const { store, path, images } = await sandbox(t)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  const jpg = Buffer.from('/9j/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAJgABAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAAPwA//9k=', 'base64')
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAAUAAAALAAAAAABAAEAAAICRAEAIfkEABQAAAAsAAAAAAEAAQAAAgJMAQA7', 'base64')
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
})

test('images 連接至其他目錄時不列出或送出外部檔案', async t => {
  const { store, root, images } = await sandbox(t)
  const other = join(root, 'other')
  await fs.mkdir(other)
  await fs.writeFile(join(other, '圖.png'), '外部檔案')
  await fs.symlink(other, images, 'junction')
  assert.deepEqual(await store.images(), [])
  await assert.rejects(store.render('[圖片:圖.png]'))
})
