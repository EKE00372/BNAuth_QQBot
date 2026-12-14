import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  realpathSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'

test('Windows 安裝、重跑及搬遷只更新指定連接點，保留宿主、兩版外掛及同名實體目錄', {
  skip: process.platform !== 'win32',
}, t => {
  const temp = realpathSync(tmpdir())
  const root = mkdtempSync(join(temp, 'qqbot-install-'))
  const parent = join(root, '測試 & 詩句 !')
  const host = join(parent, 'LuckyLilliaBot')
  const data = join(host, 'bin', 'llbot', 'data')
  const link = join(data, 'plugins', 'bnauth-qqbot')
  const qq = join(parent, 'BNAuth_QQBot')
  const old = join(parent, '舊位置')
  const plugin = join(qq, 'plugin')
  function checked() {
    assert.equal(dirname(realpathSync(root)), temp)
    assert.match(basename(root), /^qqbot-install-[\w-]+$/)
    assert.equal(realpathSync(root), root)
  }
  t.after(() => {
    checked()
    if (lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(link)
    rmSync(root, { recursive: true })
  })

  function prepare(folder) {
    const target = join(folder, 'plugin')
    mkdirSync(join(target, 'lib'), { recursive: true })
    const installer = readFileSync(new URL('../安裝.cmd', import.meta.url), 'utf8')
    writeFileSync(join(folder, '安裝.cmd'), installer.replace(/\r?\n/g, '\r\n'))
    writeFileSync(join(target, 'package.json'), '{}')
    writeFileSync(join(target, 'lib', 'index.js'), '// test')
  }
  function install(cwd, reply = '', expected = 0) {
    const result = spawnSync(process.env.ComSpec, ['/d', '/c', '安裝.cmd'], {
      cwd, input: reply + '\r\n', encoding: 'utf8', timeout: 15000, windowsHide: true,
    })
    assert.ifError(result.error)
    assert.equal(result.status, expected, result.stdout + result.stderr)
    return result.stdout
  }
  prepare(old)
  assert.match(install(old, '', 1), /LuckyLilliaBot/)
  assert.ok(!existsSync(host))
  mkdirSync(data, { recursive: true })
  writeFileSync(join(host, 'LuckyLillia.exe'), '')
  writeFileSync(join(data, 'plugins.json'), '保留')
  install(old)
  assert.equal(realpathSync(link), join(old, 'plugin'))
  assert.match(install(old), /已正確/)
  writeFileSync(join(old, 'plugin', 'original.txt'), '舊版')
  const legacy = join(parent, 'QQBot')
  prepare(legacy)
  writeFileSync(join(legacy, 'config.json'), '["123"]')
  const output = install(legacy, 'N')
  assert.ok(output.includes(old) && output.includes(legacy), output)
  assert.equal(realpathSync(link), join(old, 'plugin'))
  install(legacy, 'Y')
  assert.equal(realpathSync(link), join(legacy, 'plugin'))
  assert.equal(readFileSync(join(old, 'plugin', 'original.txt'), 'utf8'), '舊版')

  renameSync(legacy, qq)
  assert.match(install(qq, 'Y'), /已建立 BNAuth_QQBot 連接點/)
  assert.equal(realpathSync(link), plugin)
  assert.equal(readFileSync(join(qq, 'config.json'), 'utf8'), '["123"]')

  // 整套一起搬遷後，舊的絕對路徑失效。
  const moved = join(root, '搬遷')
  checked()
  renameSync(parent, moved)
  const movedLink = join(moved, 'LuckyLilliaBot', 'bin', 'llbot', 'data', 'plugins', 'bnauth-qqbot')
  install(join(moved, 'BNAuth_QQBot'), 'Y')
  assert.equal(realpathSync(movedLink), join(moved, 'BNAuth_QQBot', 'plugin'))
  unlinkSync(movedLink)
  checked()
  renameSync(moved, parent)
  mkdirSync(link)
  writeFileSync(join(link, 'local.txt'), '實體')
  assert.match(install(qq, 'Y', 1), /已保留/)
  assert.equal(readFileSync(join(link, 'local.txt'), 'utf8'), '實體')
  assert.equal(readFileSync(join(data, 'plugins.json'), 'utf8'), '保留')
})
