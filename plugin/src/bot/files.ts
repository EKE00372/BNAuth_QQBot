import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import { join } from 'node:path'

export async function readUtf8(path: string): Promise<string> {
  return new TextDecoder('utf-8', { fatal: true }).decode(await fs.readFile(path))
}

export async function readPoems(root: string): Promise<string[]> {
  try {
    const text = await readUtf8(join(root, 'poem.txt'))
    const lines = text.split(/\r\n?|\n/).filter(line => line.trim() !== '')
    if (lines.length) return lines
  } catch {
    // 缺檔、無法讀取或編碼錯誤均沿用同一句。
  }
  return ['肚子空空，不會唸詩']
}

const numeric = new Intl.Collator('en', { numeric: true })
export function groupIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every(id => typeof id === 'string' && /^\d+$/.test(id))) {
    throw new Error('群號須為純數字字串。')
  }
  return [...new Set<string>(value)].sort(numeric.compare)
}

// 每個資料目錄只會有一套啟用中的外掛。重連核對與套用須等前次讀寫完成。
export class Serial {
  private tail: Promise<void> = Promise.resolve()

  run<T>(job: () => Promise<T>): Promise<T> {
    const result = this.tail.then(job)
    this.tail = result.then(() => {}, () => {})
    return result
  }

  idle(): Promise<void> { return this.tail }
}

async function readConfig(path: string): Promise<string[]> {
  let bytes: Buffer
  try {
    bytes = await fs.readFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw new Error('設定檔讀取失敗，請檢查權限。')
  }
  try {
    return groupIds(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
  } catch {
    throw new Error('設定檔損毀，請修復。')
  }
}

export class ConfigStore {
  private readonly path: string
  private readonly queue = new Serial()

  constructor(root: string) { this.path = join(root, 'config.json') }

  read(): Promise<string[]> { return this.queue.run(() => readConfig(this.path)) }
  idle(): Promise<void> { return this.queue.idle() }

  async save(ids: string[]): Promise<string[]> {
    const next = groupIds(ids)
    return this.queue.run(async () => {
      const current = await readConfig(this.path)
      if (current.length === next.length && current.every((id, i) => id === next[i])) return current

      const tmp = this.path + '.' + randomUUID() + '.tmp'
      const text = JSON.stringify(next)
      try {
        await fs.writeFile(tmp, text, { flag: 'wx', flush: true })
        if (await readUtf8(tmp) !== text) throw new Error()
        await fs.rename(tmp, this.path)
        return next
      } catch {
        await fs.unlink(tmp).catch(() => {})
        throw new Error('套用失敗，請重試。')
      }
    })
  }
}
