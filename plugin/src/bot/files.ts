import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { compareIds, type GroupSelection, type ReplyIssue, type ReplyPart, type ReplyRule } from '../contracts.js'
import { imageMime, isReplyRuleList, normalizeRule, splitReply, validateRules } from '../unattended/replies.js'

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

export function groupIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every(id => typeof id === 'string' && /^\d+$/.test(id))) {
    throw new Error('群號須為純數字字串。')
  }
  return [...new Set<string>(value)].sort(compareIds)
}

export function groupSelection(input: unknown): GroupSelection {
  const value = input as Partial<GroupSelection> | null
  return { replies: groupIds(value?.replies), codes: groupIds(value?.codes) }
}

function readSelection(value: unknown): GroupSelection {
  if (!Array.isArray(value)) return groupSelection(value)
  // 舊版每個追蹤群都啟用兩種功能，修改選群時才換成新格式。
  const ids = groupIds(value)
  return { replies: ids, codes: [...ids] }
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

abstract class JsonStore<T> {
  protected readonly queue = new Serial()

  constructor(private readonly path: string, private readonly parse: (value: unknown) => T, private readonly empty: () => T,
    private readonly readError: string, private readonly formatError: string) {}

  read(): Promise<T> { return this.queue.run(() => this.load()) }
  idle(): Promise<void> { return this.queue.idle() }

  private async load(): Promise<T> {
    let bytes: Buffer
    try {
      bytes = await fs.readFile(this.path)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return this.empty()
      throw new Error(this.readError)
    }
    try {
      return this.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    } catch {
      throw new Error(this.formatError)
    }
  }

  protected async replace(next: T) {
    const text = JSON.stringify(next)
    if (JSON.stringify(await this.load()) === text) return
    const tmp = this.path + '.' + randomUUID() + '.tmp'
    try {
      await fs.writeFile(tmp, text, { flag: 'wx', flush: true })
      if (await readUtf8(tmp) !== text) throw new Error()
      await fs.rename(tmp, this.path)
    } catch {
      await fs.unlink(tmp).catch(() => {})
      throw new Error('套用失敗，請重試。')
    }
  }
}

export class ConfigStore extends JsonStore<GroupSelection> {
  constructor(root: string) {
    super(join(root, 'config.json'), readSelection, () => ({ replies: [], codes: [] }),
      '設定檔讀取失敗，請檢查權限。', '設定檔損毀，請修復。')
  }

  async save(selection: GroupSelection): Promise<GroupSelection> {
    const next = groupSelection(selection)
    return this.queue.run(async () => {
      await this.replace(next)
      return next
    })
  }
}

export class ReplyStore extends JsonStore<ReplyRule[]> {
  private readonly directory: string

  constructor(root: string) {
    super(join(root, 'replies.json'), value => {
      if (!isReplyRuleList(value) || validateRules(value).length) throw new Error()
      return value.map(normalizeRule)
    }, () => [], '自動回覆檔讀取失敗，請檢查權限後重載外掛。', '自動回覆檔損毀，請修復後重載外掛。')
    this.directory = join(root, 'images')
  }

  async images(): Promise<string[]> {
    try {
      if (!(await fs.lstat(this.directory)).isDirectory()) return []
      const files = await fs.readdir(this.directory, { withFileTypes: true })
      return files.filter(file => file.isFile() && imageMime(file.name)).map(file => file.name).sort()
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw new Error('圖片目錄讀取失敗，請檢查權限。')
    }
  }

  save(rules: ReplyRule[]): Promise<ReplyIssue[]> {
    return this.queue.run(async () => {
      const needsImages = rules.some(row => row.enabled !== false && row.reply.includes('[圖片:'))
      const images = needsImages ? await this.images() : undefined
      const issues = validateRules(rules, images)
      if (!issues.length) await this.replace(rules.map(normalizeRule))
      return issues
    })
  }

  async render(reply: string): Promise<ReplyPart[]> {
    const result: ReplyPart[] = []
    let checked = false
    for (const part of splitReply(reply)) {
      if (typeof part === 'string') {
        result.push(part)
        continue
      }
      // 目錄和圖片都不跟隨連結，發送時才讀取原檔。
      if (!checked && !(await fs.lstat(this.directory)).isDirectory()) throw new Error('圖片目錄無效。')
      checked = true
      const path = join(this.directory, part.name)
      if (!(await fs.lstat(path)).isFile()) throw new Error('圖片檔案無效。')
      result.push({ bytes: await fs.readFile(path), mime: part.mime })
    }
    return result
  }
}
