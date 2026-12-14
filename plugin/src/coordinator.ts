import type { Connection, Host, Incoming, LogEntry, LogQuery, Membership, Notice, ReplyLine, SendResult, Snapshot } from './contracts.js'
import { Batches, isRequest } from './unattended/batches.js'
import { Monitor } from './unattended/monitor.js'
import { Table } from './authenticator/table.js'

type Event = 'stop' | 'connected' | 'online' | 'offline' | 'saved' | 'saveFailed' |
  'applyFailed' | 'loaded' | 'loadFailed' | 'reloaded' | 'reloadFailed' | 'received' | SendResult

export interface Services {
  version: string
  config: { read(): Promise<string[]>; save(ids: string[]): Promise<string[]>; idle(): Promise<void> }
  journal: {
    start(): Promise<void>
    write(kind: Event, meta?: Pick<LogEntry, 'group'|'count'|'received'>): Promise<void>
    missing: LogEntry[]; query(query: LogQuery): Promise<LogEntry[]>; groups(): Promise<string[]>
  }
  tablePath: string
  poems: string[]
  readTable(): Promise<string>
}

const equal = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i])

export class Coordinator {
  private readonly monitor = new Monitor()
  private readonly table: Table
  private readonly batches = new Batches()
  private wake?: NodeJS.Timeout
  private readonly receipts = new Set<NodeJS.Timeout>()
  private unsubscribe?: () => void
  private request?: { controller: AbortController; change?: Membership }
  private view?: (event: Notice) => void
  private background = false
  private generation = 0
  private saved: string[] = []
  private failed?: string[]
  private configError = ''
  private pending = false
  private closed = false
  private logRevision = 0
  private loadingTable?: Promise<void>

  constructor(private readonly host: Host, private readonly services: Services) {
    this.table = new Table(services.tablePath)
  }

  async start() {
    await Promise.all([this.services.journal.start(), this.verify()])
    if (this.closed) return
    this.reconcile(this.saved)
    this.unsubscribe = this.host.subscribe({
      connection: info => this.connection(info),
      watches: group => this.monitor.watches(group),
      refresh: change => { void this.refresh(change) },
      scope: () => {
        if (this.closed) return
        // 宿主可能過濾新群的入群通知，僅核對已知群無法發現這些群。
        this.reconcile()
        if (this.monitor.online) void this.refresh()
        else this.publish()
      },
      message: event => this.message(event)
    })
    void this.reload(true)
  }

  private async record(kind: Event, meta?: Pick<LogEntry,'group'|'received'|'count'>) {
    await this.services.journal.write(kind, meta)
    this.logRevision++
    this.publish()
  }

  private reconcile(next?: string[]) {
    const removed = this.monitor.reconcile(id => this.host.allowed(id), this.saved, next)
    for (const group of removed) this.batches.remove(group)
    if (this.wake && !this.batches.size) this.cancelQueue()
  }

  private connection(info: Connection) {
    if (this.closed) return
    const before = this.monitor.qq
    const switched = this.monitor.account !== info.account
    if (!info.online || switched) this.cancelQueue()
    if (switched) this.cancelReceipts()
    this.request?.controller.abort()
    this.monitor.connection(info)
    this.reconcile()
    if (info.online) {
      if (before !== 'online' || switched) void this.record(!switched && before === 'disconnected' ? 'online' : 'connected')
      void this.refresh()
    } else {
      if (before === 'online') void this.record('offline')
      this.publish()
    }
  }

  async refresh(change?: Membership) {
    if (this.closed || !this.monitor.online) return
    // NTQQ 可就同一次入群分別通知群組和成員變更。不同群、反向事件及失敗重試仍要查。
    const pending = this.request?.change
    if (change && (this.monitor.membership(change.group) === change.joined ||
      (pending?.group === change.group && pending.joined === change.joined))) return
    this.request?.controller.abort()
    const current = new AbortController()
    this.request = { controller: current, change }
    this.monitor.loading = 'loading'
    this.publish()
    try {
      const rows = await this.host.groups(this.monitor.account, current.signal)
      if (current.signal.aborted) return
      this.monitor.groups(rows)
      this.reconcile()
    } catch {
      if (current.signal.aborted) return
      this.monitor.loading = 'error'
    }
    this.request = undefined
    this.publish()
  }

  private message(event: Incoming) {
    if (this.closed) return
    if (!event.id && (!this.view || this.background)) return
    const chat = this.monitor.receive(event)
    if (!chat) return
    if (!this.background) this.view?.({ type: 'live', group: event.group, chat, cached: !!event.id, updated: Date.now() })
    if (!isRequest(event) || !this.table.has(event.text)) return
    const received = Date.now()
    void this.record('received', { group: event.group, received })
    this.batches.add(event.group, event.text, event.sender, received)
    this.dispatch()
  }

  private cancelQueue() {
    clearTimeout(this.wake)
    this.wake = undefined
    this.batches.clear()
  }

  private cancelReceipts() {
    for (const timer of this.receipts) clearTimeout(timer)
    this.receipts.clear()
  }

  // 間隔看單調時鐘，對齊碼看發送當下的系統時間。閒置時沒有輪詢。
  private dispatch() {
    if (this.wake || !this.batches.size) return
    const now = performance.now()
    const batch = this.batches.take(now)
    if (batch) {
      const { group, count, received } = batch
      const time = Date.now()
      const lines: ReplyLine[] = []
      const poems = this.services.poems
      for (const { text, people } of batch.lines) {
        const code = this.table.code(text, time)
        if (!code) continue
        const poem = poems[Math.floor(Math.random() * poems.length)]
        lines.push({ text: code + ' | ' + poem, people })
      }
      const meta = { group, received, count: count > 1 ? count : undefined }
      if (lines.length) this.send(lines, meta)
      else void this.record('failed', meta)
    }
    if (this.batches.size && !this.wake) {
      this.wake = setTimeout(() => {
        this.wake = undefined
        this.dispatch()
      }, this.batches.wait(performance.now()))
    }
  }

  private send(lines: ReplyLine[], meta: { group: string; received: number; count?: number }) {
    // 每筆送出只接受一次結果，換號、停用或已逾時均忽略晚到的回執。
    const finish = (result: SendResult) => {
      if (!this.receipts.delete(timer)) return
      clearTimeout(timer)
      void this.record(result, meta)
    }
    const timer = setTimeout(() => finish('unknown'), 15_000)
    this.receipts.add(timer)
    void this.host.send(this.monitor.account, meta.group, lines).then(finish, () => finish('unknown'))
  }

  private async verify() {
    if (this.pending || this.configError) return
    try {
      const saved = await this.services.config.read()
      if (!this.pending && !this.closed) this.saved = saved
    } catch (error) {
      if (!this.pending && !this.closed) this.configError = (error as Error).message
    }
  }

  // 頁面只控制推送。關頁、斷流及隱藏期間後端照常暫存。
  suspend() { this.background = true }
  get suspended() { return this.background }

  async open(deliver: (event: Notice) => void, current = () => true, hidden = false) {
    const opening = ++this.generation
    const restoring = this.background
    this.background = hidden
    if (!restoring) await this.verify()
    if (this.closed || this.generation !== opening || !current()) return
    if (!this.pending && !equal(this.saved, this.monitor.active)) this.failed = this.saved
    this.view = deliver
    this.publish()
  }

  detach(release: boolean) {
    this.generation++
    this.view = undefined
    if (release) this.background = false
  }

  async apply(ids: string[]) {
    if (this.closed || this.configError || this.pending) return
    const storedAlready = equal(ids, this.saved)
    if (storedAlready && equal(ids, this.monitor.active) && !(this.failed && equal(ids, this.failed))) return
    this.pending = true
    this.failed = undefined
    this.publish()
    let saved = false
    try {
      const stored = storedAlready ? await this.services.config.read() : await this.services.config.save(ids)
      if (this.closed) return
      this.saved = stored
      if (!equal(stored, ids)) throw Error('設定已變更')
      saved = true
      this.reconcile(stored)
      await this.record('saved')
    } catch (error) {
      if (this.closed) return
      this.failed = ids
      const reason = (error as Error).message
      if (!saved && reason.startsWith('設定檔')) this.configError = reason
      await this.record(saved ? 'applyFailed' : 'saveFailed')
    } finally {
      this.pending = false
      this.publish()
    }
  }

  reload(initial = false): Promise<void> {
    if (this.closed) return Promise.resolve()
    if (this.loadingTable) return this.loadingTable
    this.cancelQueue()
    const task = this.table.load(() => this.services.readTable())
    this.loadingTable = task.then(async () => {
      if (this.closed) return
      if (this.table.state.status === 'ready') {
        await this.record(initial ? 'loaded' : 'reloaded', { count: this.table.state.last?.count })
      } else await this.record(initial ? 'loadFailed' : 'reloadFailed')
    }).finally(() => { this.loadingTable = undefined })
    this.publish()
    return this.loadingTable
  }

  snapshot(): Snapshot {
    const m = this.monitor, unsaved = this.services.journal.missing
    return {
      version: this.services.version, updated: Date.now(), qq: m.qq, loading: m.loading,
      groups: m.rows(this.saved), saved: this.saved, active: m.active, watching: m.watching,
      configError: this.configError, pending: this.pending, failed: this.failed,
      chats: m.chats(), table: this.table.state, logError: !!unsaved.length,
      unsaved, logRevision: this.logRevision
    }
  }

  private publish() {
    if (!this.closed && !this.background) this.view?.({ type: 'state', state: this.snapshot() })
  }

  async stop() {
    if (this.closed) return
    this.closed = true
    this.cancelQueue()
    this.cancelReceipts()
    this.request?.controller.abort()
    this.unsubscribe?.()
    this.detach(true)
    this.monitor.dispose()
    this.table.dispose()
    await this.services.config.idle()
    await this.services.journal.write('stop')
  }
}
