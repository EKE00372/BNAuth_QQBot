import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

const [directory, op, ...args] = process.argv.slice(2)
if (!directory || !op || directory === '--help') {
  console.log('node tools/simulate.mjs <BNAuth_QQBot目錄> <命令> [參數]')
  console.log('online [QQ號] | offline | groups [群號:群名 ...] | restrict [群號 ...]')
  console.log('fail（下次載入失敗） | recover | message 群號 文字 [暱稱] [訊息ID，- 表示空ID] [發言者QQ號]')
  console.log('load [秒數，預設180]（甲乙兩群合計每秒一則） | short（含前後各一分鐘閒置）')
  process.exit(directory === '--help' ? 0 : 1)
}

const inbox = resolve(directory, '.QQBOT_SIMULATION')
async function send(args) {
  if (!existsSync(inbox)) throw Error('找不到測試入口，請啟用測試版並指定 BNAuth_QQBot 目錄。')
  const file = join(inbox, randomUUID() + '.json')
  const limit = Date.now() + 5000
  try {
    writeFileSync(file + '.tmp', JSON.stringify(args), { flag: 'wx' })
    renameSync(file + '.tmp', file)
    while (!existsSync(file + '.done')) {
      if (Date.now() > limit) throw Error('測試版未回覆，請確認外掛已啟用。')
      await wait(25)
    }
    const result = readFileSync(file + '.done', 'utf8')
    if (result !== 'ok') throw Error(result)
  } finally {
    for (const suffix of ['.tmp', '', '.pending', '.done']) rmSync(file + suffix, { force: true })
  }
}

try {
  if (op === 'load' || op === 'short') {
    const seconds = op === 'short' ? 180 : Number(args[0] ?? 180)
    if (!Number.isSafeInteger(seconds) || seconds < 1) throw Error('秒數須為正整數。')
    const idle = op === 'short' ? 60_000 : 0
    const start = performance.now() + idle
    console.log('請先確認已套用甲、乙兩群，並保持測試版上線。')
    for (let i = 0; i < seconds; i++) {
      await wait(Math.max(0, start + i * 1000 - performance.now()))
      await send(['message', i % 2 ? '100000' : '99999', '負載測試 ' + (i + 1)])
    }
    await wait(Math.max(0, start + seconds * 1000 + idle - performance.now()))
    console.log('模擬完成，共 ' + seconds + ' 則。')
  } else await send([op, ...args])
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
