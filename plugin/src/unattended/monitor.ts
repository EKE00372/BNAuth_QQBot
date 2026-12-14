import type { Chat, Connection, Group, GroupRow, Incoming, Snapshot } from '../contracts.js'

import { compareIds } from '../contracts.js'

export class Monitor {
  private joined?: Map<string, Group>
  private blocked = new Set<string>()
  private histories = new Map<string, Chat[]>()
  private seen = new Map<string, Set<string>>()
  private seq = 0
  private current: Connection = { account: '', online: false }
  private connected = false
  active: string[] = []
  watching: string[] = []
  loading: Snapshot['loading'] = 'idle'
  get account() { return this.current.account }
  get online() { return this.current.online }
  get qq(): Snapshot['qq'] { return this.online ? 'online' : this.connected ? 'disconnected' : 'offline' }

  connection(value: Connection) {
    if (value.account !== this.account) {
      this.joined = undefined
      this.seen.clear()
      this.clearChats()
      this.connected = false
    }
    this.current = value
    this.connected ||= value.online
    this.loading = value.online ? 'loading' : 'idle'
  }

  groups(list: Group[]) {
    this.joined = new Map(list.map(item => [item.id, item]))
    this.loading = 'idle'
  }

  // 先計算完整的新清單。若宿主範圍查詢失敗，舊清單與暫存維持原狀。
  reconcile(allowed: (id: string) => boolean, saved: string[], active = this.active) {
    const ids = new Set([...(this.joined?.keys() ?? []), ...active, ...saved])
    const blocked = new Set([...ids].filter(id => !allowed(id)))
    const watching = active.filter(id => !blocked.has(id) && this.joined?.has(id))
    const removed = this.watching.filter(id => !watching.includes(id))
    for (const id of removed) {
      this.histories.delete(id)
      this.seen.delete(id)
    }
    const lifted = [...this.blocked].some(id => ids.has(id) && !blocked.has(id))
    this.blocked = blocked
    this.watching = watching
    this.active = active
    return { lifted, removed }
  }

  rows(saved: string[]): GroupRow[] {
    const ids = [...new Set([...(this.joined?.keys() ?? []), ...this.active, ...saved])].sort(compareIds)
    return ids.map(id => ({
      ...(this.joined?.get(id) ?? { id }), restricted: this.blocked.has(id),
      absent: !!this.joined && !this.joined.has(id)
    }))
  }

  receive(event: Incoming, visible: boolean): Chat | true | undefined {
    const { id, group, account, time, text, nickname } = event
    if (!text || !this.online || account !== this.account || !this.watching.includes(group)) return
    if (id) {
      const ids = this.seen.get(group) ?? new Set<string>()
      if (ids.has(id)) return
      ids.add(id)
      this.seen.set(group, ids)
    }
    if (!visible) return true
    const chat = { time, nickname, text, seq: ++this.seq }
    if (!id) return chat
    const rows = this.histories.get(group) ?? []
    rows.push(chat)
    if (rows.length > 20) rows.shift()
    this.histories.set(group, rows)
    return true
  }

  chats() {
    return Object.fromEntries(Array.from(this.histories, ([key, rows]) => [key, rows.slice()]))
  }

  // 關閉後台只釋放聊天內容，仍須辨認宿主重送的請求。
  clearChats() {
    this.histories.clear()
  }

  dispose() {
    this.clearChats()
    this.seen.clear()
    this.joined = undefined
    this.watching = []
  }
}
