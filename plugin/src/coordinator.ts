import type { Connection, Host, Incoming, LogEntry, LogQuery, Notice, Snapshot } from './contracts.js'
import { Monitor } from './unattended/monitor.js'
import { Table } from './authenticator/table.js'

type Event = 'stop' | 'connected' | 'online' | 'offline' | 'saved' | 'saveFailed' |
  'applyFailed' | 'loaded' | 'loadFailed' | 'reloaded' | 'reloadFailed'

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
  private unsubscribe?: () => void
  private request?: AbortController
  private view?: (event: Notice) => void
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
      refresh: () => { void this.refresh() },
      scope: () => {
        if (this.closed) return
        // 受限時宿主也可能略過入退群通知。解除後核對目前帳號的群列表。
        if (this.reconcile() && this.monitor.online) void this.refresh()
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
    return this.monitor.reconcile(id => this.host.allowed(id), this.saved, next)
  }

  private connection(info: Connection) {
    if (this.closed) return
    const before = this.monitor.qq
    const switched = this.monitor.account !== info.account
    this.request?.abort()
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

  async refresh() {
    if (this.closed || !this.monitor.online) return
    this.request?.abort()
    const current = this.request = new AbortController()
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
    this.publish()
  }

  private message(event: Incoming) {
    if (this.closed) return
    const result = this.monitor.receive(event, !!this.view)
    if (!result) return
    if (result !== true) this.view?.({ type: 'live', group: event.group, chat: result })
    else this.publish()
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

  async open(deliver: (event: Notice) => void, current = () => true) {
    const opening = ++this.generation
    await this.verify()
    if (this.closed || this.generation !== opening || !current()) return
    if (!this.pending && !equal(this.saved, this.monitor.active)) this.failed = this.saved
    this.view = deliver
    this.publish()
  }

  detach(release: boolean) {
    this.generation++
    this.view = undefined
    if (release) this.monitor.clearChats()
  }

  async apply(ids: string[]) {
    if (this.closed || this.configError || this.pending) return
    this.pending = true
    this.failed = undefined
    this.publish()
    let saved = false
    try {
      const stored = equal(ids, this.saved) ? await this.services.config.read() : await this.services.config.save(ids)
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
    if (!this.closed) this.view?.({ type: 'state', state: this.snapshot() })
  }

  async stop() {
    if (this.closed) return
    this.closed = true
    this.request?.abort()
    this.unsubscribe?.()
    this.detach(true)
    this.monitor.dispose()
    this.table.dispose()
    await this.services.config.idle()
    await this.services.journal.write('stop')
  }
}
