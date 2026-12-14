import type { Incoming, Prefix } from '../contracts.js'

// 佇列只存指令和請求人。讀圖時仍可合併新請求，交給宿主時才開始計算間隔。
interface Line { people: Set<string>; count: number; received: number }
export interface Batch { group: string; prefix: Prefix; lines: Map<string, Line> }

export class Batches {
  private readonly pending = new Map<string, Batch>()
  private readonly issued = new Map<string, Set<string>>()
  private cycle?: number
  private next = 0

  get first() { return this.pending.values().next().value }
  wait(now: number) { return Math.max(0, Math.ceil(this.next - now)) }

  // 只記本週期已受理的指令。換週期或重載時捨棄舊集合，晚到回執不會寫入新集合。
  issuedIn(group: string, cycle: number) {
    if (cycle !== this.cycle) {
      this.issued.clear()
      this.cycle = cycle
    }
    let commands = this.issued.get(group)
    if (!commands) {
      commands = new Set()
      this.issued.set(group, commands)
    }
    return commands
  }

  resetIssued() { this.issued.clear() }

  add(group: string, text: string, person: string, received: number) {
    const prefix = text[0] as Prefix
    const key = prefix + group
    let batch = this.pending.get(key)
    if (!batch) {
      batch = { group, prefix, lines: new Map() }
      this.pending.set(key, batch)
    }
    const line = batch.lines.get(text) ?? { people: new Set<string>(), count: 0, received }
    line.people.add(person)
    line.count++
    batch.lines.set(text, line)
  }

  finish(batch: Batch, sentAt?: number) {
    this.pending.delete(batch.prefix + batch.group)
    if (sentAt !== undefined) this.next = sentAt + 2000
  }

  remove(group: string) {
    this.pending.delete('!' + group)
    this.pending.delete('-' + group)
  }

  clear(prefix?: Prefix) {
    if (!prefix) return this.pending.clear()
    for (const [key, batch] of this.pending) if (batch.prefix === prefix) this.pending.delete(key)
  }
}

export function countdown(seconds: number) {
  const hint = Math.random() < 0.5 ? '這個技能還沒有準備好' : '你還不能這麼做'
  return hint + '，下個驗證碼還要 ' + seconds + ' 秒'
}

export function isRequest(event: Incoming): event is Incoming & { sender: string } {
  return !!event.id && !!event.sender && !event.self && event.plain &&
    (event.text.startsWith('-') || event.text.startsWith('!')) && !/\s/u.test(event.text)
}
