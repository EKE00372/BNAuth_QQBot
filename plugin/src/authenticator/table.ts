import type { TableState } from '../contracts.js'

type Summary = { count: number; offset: number }
type Result = { errors: string[]; summary?: Summary }

function object(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

export function inspectTable(text: string): Result {
  const errors: string[] = []
  const fail = (reason: string) => ({ errors: [...errors, reason] })
  if (!text.trim()) return fail('資料表為空。')
  let data: unknown
  try { data = JSON.parse(text) } catch { return fail('資料表格式錯誤。') }
  if (!object(data)) return fail('資料表格式錯誤。')
  const sync = data.service_time_sync
  const battle = object(sync) && sync.battlenet
  const offset = object(battle) ? battle.offset_ms : undefined
  if (!object(battle)) errors.push('缺少校時紀錄。')
  else if (!Number.isSafeInteger(offset)) errors.push('校時偏移無效。')
  if (!Array.isArray(data.authenticators)) return fail('驗證器清單格式錯誤。')

  const secrets = new Map<string, number[]>(), aliases = new Map<string, number[]>()
  function record(map: Map<string, number[]>, key: string, row: number) {
    const rows = map.get(key) ?? []
    rows.push(row)
    map.set(key, rows)
  }
  data.authenticators.forEach((item: unknown, index: number) => {
    const row = index + 1
    const error = (reason: string) => errors.push('第 ' + row + ' 筆' + reason + '。')
    if (!object(item)) return error('格式錯誤')
    if (Object.keys(item).some(key => !['secret','name','alias'].includes(key))) error('含未定義欄位')
    const { secret, name, alias } = item
    if (typeof secret !== 'string' || !/^[\da-fA-F]{40}$/.test(secret)) error('密鑰格式錯誤')
    else record(secrets, secret.toLowerCase(), row)
    if (typeof name !== 'string' || !name.trim()) error('名稱為空或格式錯誤')
    if (typeof alias !== 'string') error('別名格式錯誤')
    else if (!alias.trim()) error('別名為空')
    else if (alias === '-') error('別名不可只有「-」')
    else record(aliases, alias.startsWith('-') ? alias : '-' + alias, row)
  })
  for (const rows of secrets.values()) if (rows.length > 1) errors.push('第 ' + rows.join('、') + ' 筆密鑰重複。')
  for (const rows of aliases.values()) if (rows.length > 1) errors.push('第 ' + rows.join('、') + ' 筆別名對應相同指令。')
  if (errors.length || typeof offset !== 'number') return { errors }
  return { errors, summary: { count: data.authenticators.length, offset } }
}

export class Table {
  private offset?: number
  private task?: Promise<void>
  private closed = false
  state: TableState

  constructor(path: string) {
    this.state = { path, status: 'loading', errors: [] }
  }

  correctedTime(now = Date.now()) { return this.offset === undefined ? undefined : now + this.offset }

  load(read: () => Promise<string>): Promise<void> {
    if (this.closed) return Promise.resolve()
    if (this.task) return this.task
    this.offset = undefined
    this.state = { ...this.state, status: 'loading', errors: [] }
    this.task = Promise.resolve().then(read).then(inspectTable, (error): Result => ({
      errors: [error?.code === 'ENOENT' ? '找不到資料表。' : '資料表讀取失敗。']
    })).then(({ summary, errors }) => {
      if (this.closed) return
      if (!summary) {
        this.state = { ...this.state, status: 'error', errors: [...errors, '修復後請按「重新載入」。'] }
        return
      }
      this.offset = summary.offset
      this.state = { path: this.state.path, status: 'ready', errors: [], last: { count: summary.count, time: Date.now() } }
    }).finally(() => { this.task = undefined })
    return this.task
  }

  dispose() { this.closed = true; this.offset = undefined }
}
