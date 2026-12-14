import type { Incoming } from '../contracts.js'

// 佇列只存指令和請求人，由協調器在輪到該群時組裝回覆。
interface Line { text: string; people: Set<string> }
interface Batch { lines: Map<string, Line>; count: number; received: number }

export class Batches {
  private readonly pending = new Map<string, Batch>()
  private next = 0

  get size() { return this.pending.size }
  wait(now: number) { return Math.max(0, Math.ceil(this.next - now)) }

  add(group: string, text: string, person: string, received: number) {
    const batch = this.pending.get(group) ?? { lines: new Map<string, Line>(), count: 0, received }
    const line = batch.lines.get(text) ?? { text, people: new Set<string>() }
    line.people.add(person)
    batch.lines.set(text, line)
    batch.count++
    this.pending.set(group, batch)
  }

  take(now: number) {
    if (now < this.next) return
    const first = this.pending.entries().next()
    if (first.done) return
    const [group, { lines, count, received }] = first.value
    this.pending.delete(group)
    this.next = now + 2000
    return { group, count, received, lines: Array.from(lines.values(), item => ({
      text: item.text, people: [...item.people]
    })) }
  }

  remove(group: string) { this.pending.delete(group) }
  clear() { this.pending.clear() }
}

export function isRequest(event: Incoming): event is Incoming & { sender: string } {
  return !!event.id && !!event.sender && !event.self && event.plain &&
    event.text.startsWith('-') && !/\s/u.test(event.text)
}
