import type { Chat, Connection, Group, GroupRow, GroupSelection, Incoming, Prefix, Snapshot } from '../contracts.js'

import { chatLimit, compareIds, selectedIds } from '../contracts.js'

export class Monitor {
  private joined?: Map<string, Group>
  private blocked = new Set<string>()
  // 以訊息 ID 為鍵，依收訊順序保留每群最近 20 則。移除訊息時一併解除判重。
  private histories = new Map<string, Map<string, Chat>>()
  private seq = 0
  private current: Connection = { account: '', online: false }
  private connected = false
  active: GroupSelection = { replies: [], codes: [] }
  watching: string[] = []
  loading: Snapshot['loading'] = 'idle'
  get account() { return this.current.account }
  get online() { return this.current.online }
  get qq(): Snapshot['qq'] { return this.online ? 'online' : this.connected ? 'disconnected' : 'offline' }

  connection(value: Connection) {
    if (value.account !== this.account) {
      this.joined = undefined
      this.histories.clear()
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

  membership(group: string) { return this.loading === 'idle' ? this.joined?.has(group) : undefined }

  // 先計算完整的新清單。若宿主範圍查詢失敗，舊清單與暫存維持原狀。
  reconcile(allowed: (id: string) => boolean, saved: GroupSelection, active = this.active) {
    const selected = selectedIds(active)
    const ids = new Set([...(this.joined?.keys() ?? []), ...selected, ...saved.replies, ...saved.codes])
    const blocked = new Set([...ids].filter(id => !allowed(id)))
    const watching = selected.filter(id => !blocked.has(id) && this.joined?.has(id))
    for (const id of this.watching) if (!watching.includes(id)) this.histories.delete(id)
    this.blocked = blocked
    this.watching = watching
    this.active = active
  }

  rows(saved: GroupSelection): GroupRow[] {
    const ids = [...new Set([...(this.joined?.keys() ?? []),
      ...this.active.replies, ...this.active.codes, ...saved.replies, ...saved.codes])].sort(compareIds)
    return ids.map(id => ({
      ...(this.joined?.get(id) ?? { id }), restricted: this.blocked.has(id),
      absent: !!this.joined && !this.joined.has(id)
    }))
  }

  watches(group: string) { return this.online && this.watching.includes(group) }

  enabled(group: string, prefix: Prefix) {
    return (prefix === '!' ? this.active.replies : this.active.codes).includes(group)
  }

  receive(event: Incoming): Chat | undefined {
    const { id, group, account, time, text, nickname } = event
    if (!text || account !== this.account || !this.watches(group)) return
    if (!id) return { time, nickname, text, seq: ++this.seq }
    let rows = this.histories.get(group)
    if (!rows) {
      rows = new Map()
      this.histories.set(group, rows)
    }
    if (rows.has(id)) return
    const chat = { time, nickname, text, seq: ++this.seq }
    rows.set(id, chat)
    if (rows.size > chatLimit) rows.delete(rows.keys().next().value!)
    return chat
  }

  chats() {
    return Object.fromEntries(Array.from(this.histories, ([key, rows]) => [key, Array.from(rows.values())] as const))
  }

  dispose() {
    this.histories.clear()
    this.joined = undefined
    this.watching = []
  }
}
