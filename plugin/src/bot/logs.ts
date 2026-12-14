import fs from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { botTitle, type LogEntry, type LogMeta, type LogQuery } from '../contracts.js'
import { groupIds, Serial } from './files.js'

// 只收事件種類和結構化數字。聊天內容、宿主回覆及例外原文均不進入日誌。
const events = {
  start: [botTitle, '啟動', '已啟動'],
  stop: [botTitle, '停止', '已停止'],
  connected: ['QQ 連線', '登入', '已連線'],
  offline: ['QQ 連線', '連線', '連線中斷', '等待重新連線。'],
  online: ['QQ 連線', '重連', '已恢復'],
  saved: ['追蹤群組', '選群', '已生效'],
  saveFailed: ['追蹤群組', '選群', '套用失敗', '未寫入設定檔。'],
  applyFailed: ['追蹤群組', '選群', '套用失敗', '已保存設定，仍沿用原清單。'],
  loaded: ['資料表', '載入', '已載入'],
  loadFailed: ['資料表', '載入', '載入失敗', '請查看資料表錯誤明細。'],
  reloaded: ['資料表', '重新載入', '已載入'],
  reloadFailed: ['資料表', '重新載入', '載入失敗', '已停用資料表。'],
  repliesSaved: ['自動回覆', '套用', '已生效'],
  repliesSaveFailed: ['自動回覆', '套用', '套用失敗', '未寫入回覆規則。'],
  repliesLoadFailed: ['自動回覆', '載入', '載入失敗', '請修復 replies.json 後重載外掛。'],
  imageFailed: ['群組', '回覆', '發送失敗', '圖片讀取失敗，已略過對應指令。'],
  received: ['群組', '接收', '外掛已收到'],
  accepted: ['群組', '回覆', '宿主已受理'],
  failed: ['群組', '回覆', '發送失敗', '未能送出回覆。'],
  unknown: ['群組', '回覆', '結果不明', '未收到明確結果。'],
  gap: ['日誌', '寫入', '已恢復', '寫入中斷期間的紀錄可能有缺漏。'],
}

export type EventKind = keyof typeof events
function entry(kind: EventKind, meta: LogMeta = {}): LogEntry {
  const [source, stage, result, detail] = events[kind]
  const row: LogEntry = { time: Date.now(), source, stage, result }
  if (detail) row.detail = detail
  if (typeof meta.group === 'string' && /^\d+$/.test(meta.group)) row.group = row.source = meta.group
  if (row.group && meta.prefix) {
    const source = meta.prefix === '!' ? '自動回覆' : '自動發碼'
    row.stage = source + (kind === 'received' ? ' · 接收' : ' · 發送')
  }
  if (Number.isSafeInteger(meta.received)) row.received = meta.received
  if (Number.isSafeInteger(meta.count)) {
    if (row.group) row.count = meta.count
    else if (kind === 'loaded' || kind === 'reloaded') row.result = '已載入 ' + meta.count + ' 筆'
  }
  return row
}

interface Session {
  queue: Serial
  start: LogEntry
  file?: string
  missing: LogEntry[]
  groups?: Set<string>
}

// 外掛重載時模組會重新執行。由實例程序按資料目錄保留當次日誌及寫入狀態。
const key = Symbol.for('bnauth-qqbot.journal')
const owner = process as NodeJS.Process & { [key]?: Map<string, Session> }
const sessions = owner[key] ??= new Map<string, Session>()

async function files(dir: string): Promise<string[]> {
  const names = await fs.readdir(dir, { withFileTypes: true })
  return names.filter(item => item.isFile() && /^qqbot-\d{13}\.log$/.test(item.name))
    .map(item => item.name).sort()
}

async function begin(dir: string, text: string): Promise<string> {
  await fs.mkdir(dir, { recursive: true })
  const previous = await files(dir)
  const last = previous.at(-1)
  // 系統時間往回調整時，仍以實際啟動順序保留最近十份。
  const number = Math.max(Date.now(), last ? Number(last.slice(6, -4)) + 1 : 0)
  const path = join(dir, 'qqbot-' + number + '.log')
  const tmp = path + '.tmp'
  try {
    await fs.writeFile(tmp, text)
    await fs.rename(tmp, path)
  } catch (error) {
    await fs.unlink(tmp).catch(() => {})
    throw error
  }

  // 首筆成功後才清理。最舊檔案若被占用，不順延刪除其他檔案。
  try {
    const nonempty: string[] = []
    for (const name of previous) {
      const file = join(dir, name)
      if ((await fs.stat(file)).size) nonempty.push(file)
    }
    for (const file of nonempty.slice(0, -9)) await fs.unlink(file)
  } catch {
    // 下次程序啟動再試。
  }
  return path
}

// 每份日誌由檔尾讀取，右欄各取最多十筆。切在 UTF-8 字元中間時整行留給下一塊。
async function* rows(dir: string, query?: LogQuery): AsyncGenerator<LogEntry> {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const needle = query?.search?.trim().toLowerCase() ?? ''
  for (const name of (await files(dir)).reverse()) {
    let count = 0
    const file = await fs.open(join(dir, name), 'r')
    try {
      let offset = (await file.stat()).size
      let tail: Buffer = Buffer.alloc(0)
      chunks: while (offset > 0) {
        const size = Math.min(offset, 64 * 1024)
        offset -= size
        const chunk = Buffer.allocUnsafe(size)
        const { bytesRead } = await file.read(chunk, 0, size, offset)
        if (bytesRead !== size) throw new Error('日誌讀取失敗')
        const block = tail.length ? Buffer.concat([chunk, tail]) : chunk
        const boundary = offset === 0 ? 0 : block.indexOf(10) + 1
        if (offset && !boundary) { tail = block; continue }
        tail = block.subarray(0, boundary)
        // 先按換行分隔位元組，半個中文字也只影響該行。
        for (let end = block.length; end > boundary;) {
          const start = block.lastIndexOf(10, end - 1) + 1
          const line = block.subarray(start, end)
          end = start - 1
          if (!line.length) continue
          let row: LogEntry
          try { row = JSON.parse(decoder.decode(line)) } catch { continue }
          if (!Number.isSafeInteger(row?.time) || typeof row.result !== 'string') continue
          if (query && !matches(row, query, needle)) continue
          yield row
          if (query && !query.full && ++count === 10) break chunks
        }
      }
    } finally {
      await file.close()
    }
  }
}

function localTime(time: number): string {
  const date = new Date(time)
  return new Date(time - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ')
}

function matches(row: LogEntry, query: LogQuery, needle: string): boolean {
  if (query.group && query.group !== row.group) return false
  if (query.from != null && row.time < query.from) return false
  if (query.to != null && row.time > query.to) return false
  if (!needle) return true
  const received = row.received == null ? '' : localTime(row.received).slice(-8) + ' 收到。'
  const count = row.count == null ? '' : '共合併 ' + row.count + ' 筆。'
  return [localTime(row.time), row.group, row.source, row.stage, row.result, received + count + (row.detail ?? '')]
    .some(field => field?.toLowerCase().includes(needle))
}

export class Journal {
  private readonly dir: string
  private readonly session: Session

  constructor(root: string) {
    this.dir = resolve(root, 'logs')
    const id = process.platform === 'win32' ? this.dir.toLowerCase() : this.dir
    this.session = sessions.get(id) ?? { start: entry('start'), queue: new Serial(), missing: [] }
    sessions.set(id, this.session)
  }

  get missing(): LogEntry[] { return this.session.missing.slice() }
  idle(): Promise<void> { return this.session.queue.idle() }

  start(): Promise<void> {
    this.session.groups = undefined
    return this.write('start')
  }

  write(kind: EventKind, meta?: LogMeta): Promise<void> {
    const state = this.session
    const row = kind === 'start' ? state.start : entry(kind, meta)
    return state.queue.run(async () => {
      if (state.file && kind === 'start') return
      const batch: LogEntry[] = []
      if (!state.file) batch.push(state.start)
      if (state.missing.length) batch.push({ ...entry('gap'), time: row.time })
      if (kind !== 'start') batch.push(row)
      const text = batch.map(item => JSON.stringify(item) + '\n').join('')
      try {
        if (!state.file) state.file = await begin(this.dir, text)
        // 上次可能只寫了半行。恢復時從新行續寫，不讀回或改寫原檔。
        else await fs.appendFile(state.file, state.missing.length ? '\n' + text : text)
        state.missing = []
        if (row.group) state.groups?.add(row.group)
      } catch {
        state.missing.unshift(row)
        state.missing.length = Math.min(10, state.missing.length)
      }
    })
  }

  query(query: LogQuery = {}): Promise<LogEntry[]> {
    return this.session.queue.run(async () => {
      const result: LogEntry[] = []
      try {
        for await (const row of rows(this.dir, query)) result.push(row)
      } catch {
        throw new Error('日誌讀取失敗')
      }
      // 切回仍在運行的舊實例會續寫舊檔，檔案啟動順序不代表最後寫入順序。
      result.sort((a, b) => b.time - a.time)
      return query.full ? result : result.slice(0, 10)
    })
  }

  groups(): Promise<string[]> {
    const state = this.session
    return state.queue.run(async () => {
      if (!state.groups) {
        const found = new Set<string>()
        try {
          for await (const row of rows(this.dir)) if (row.group) found.add(row.group)
        } catch {
          throw new Error('日誌讀取失敗')
        }
        state.groups = found
      }
      return groupIds([...state.groups])
    })
  }
}
