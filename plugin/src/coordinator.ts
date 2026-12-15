import type { Connection, GroupSelection, Host, Incoming, LogEntry, LogMeta, LogQuery, Membership, Notice, Prefix,
  ReplyIssue, ReplyLine, ReplyPart, ReplyRule, SendResult, Snapshot } from './contracts.js'
import { sameSelection } from './contracts.js'
import { Batches, countdown, isRequest, type Batch } from './unattended/batches.js'
import { ReplyTable, sameRules } from './unattended/replies.js'
import { Monitor } from './unattended/monitor.js'
import { Table } from './authenticator/table.js'

type Event = 'stop' | 'connected' | 'online' | 'offline' | 'saved' | 'saveFailed' |
  'applyFailed' | 'loaded' | 'loadFailed' | 'reloaded' | 'reloadFailed' | 'received' | SendResult |
  'repliesSaved' | 'repliesSaveFailed' | 'repliesLoadFailed' | 'imageFailed'

export interface Services {
  version: string
  config: {
    read(): Promise<GroupSelection>
    save(selection: GroupSelection): Promise<GroupSelection>
    idle(): Promise<void>
  }
  replies: {
    read(): Promise<ReplyRule[]>
    save(rules: ReplyRule[]): Promise<ReplyIssue[]>
    idle(): Promise<void>
    images(): Promise<string[]>
    render(reply: string): Promise<ReplyPart[]>
  }
  journal: {
    start(): Promise<void>
    write(kind: Event, meta?: LogMeta): Promise<void>
    missing: LogEntry[]; query(query: LogQuery): Promise<LogEntry[]>; groups(): Promise<string[]>
  }
  tablePath: string
  poems: string[]
  readTable(): Promise<string>
}

export class Coordinator {
  private readonly monitor = new Monitor()
  private readonly table: Table
  private readonly replies = new ReplyTable()
  private readonly batches = new Batches()
  private preparing?: Batch
  private wake?: NodeJS.Timeout
  private readonly receipts = new Set<NodeJS.Timeout>()
  private unsubscribe?: () => void
  private request?: { controller: AbortController; change?: Membership }
  private view?: (event: Notice) => void
  private background = false
  private generation = 0
  private saved: GroupSelection = { replies: [], codes: [] }
  private failed?: GroupSelection
  private configError = ''
  private pending = false
  private closed = false
  private logRevision = 0
  private loadingTable?: Promise<void>

  constructor(private readonly host: Host, private readonly services: Services) {
    this.table = new Table(services.tablePath)
  }

  async start() {
    await Promise.all([this.services.journal.start(), this.verify(), this.load('!', true)])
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

  private async record(kind: Event, meta?: LogMeta) {
    await this.services.journal.write(kind, meta)
    this.logRevision++
    this.publish()
  }

  private reconcile(next?: GroupSelection) {
    this.monitor.reconcile(id => this.host.allowed(id), this.saved, next)
    this.batches.cancel(({ group, prefix }) => !this.monitor.watches(group) || !this.monitor.enabled(group, prefix))
    this.dispatch()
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
    if (!isRequest(event)) return
    const prefix = event.text[0] as Prefix
    if (!this.monitor.enabled(event.group, prefix)) return
    const command = prefix === '!' ? this.replies.resolve(event.text) : this.table.has(event.text) && event.text
    if (!command) return
    const received = Date.now()
    void this.record('received', { group: event.group, prefix, received })
    this.batches.add(event.group, command, event.sender, received)
    this.dispatch()
  }

  private cancelQueue(prefix?: Prefix) {
    this.batches.cancel(batch => !prefix || batch.prefix === prefix)
    this.dispatch()
  }

  private cancelReceipts() {
    this.batches.resetIssued()
    for (const timer of this.receipts) clearTimeout(timer)
    this.receipts.clear()
  }

  // 只有隊首能讀圖或送出。取消一批後立刻檢查下一批，沿用原來的間隔。
  private dispatch() {
    const batch = this.batches.first
    if (!batch) {
      clearTimeout(this.wake)
      this.wake = this.preparing = undefined
      return
    }
    if (this.wake || this.preparing === batch) return
    const wait = this.batches.wait(performance.now())
    if (wait) {
      this.wake = setTimeout(() => {
        this.wake = undefined
        this.dispatch()
      }, wait)
      return
    }
    this.preparing = batch
    void this.prepare(batch)
  }

  private async prepare(batch: Batch) {
    const { group, prefix } = batch
    const cycle = prefix === '-' ? this.table.cycle() : undefined
    const issued = cycle && this.batches.issuedIn(group, cycle.index)
    const parts = new Map<string, ReplyPart[]>()
    for (const text of batch.lines.keys()) {
      if (prefix === '!') {
        try {
          parts.set(text, await this.services.replies.render(this.replies.get(text)!))
        } catch { /* 圖片無法讀取，略過整條指令。 */ }
        // 讀圖期間可能已換號、重載規則或取消追蹤，不能用群號判定是否仍屬同一批。
        if (this.preparing !== batch) return
      } else if (cycle && issued?.has(text)) {
        parts.set(text, [countdown(cycle.seconds)])
      } else if (cycle) {
        const code = this.table.code(text, cycle)
        if (code) {
          const poems = this.services.poems
          parts.set(text, [code + ' | ' + poems[Math.floor(Math.random() * poems.length)]])
        }
      }
    }
    const lines: ReplyLine[] = []
    const codes: string[] = []
    // 成功、缺圖和受限的行各記第一筆接收時間和請求數。
    const sent: LogMeta = {}, failed: LogMeta = {}, blocked: LogMeta = {}
    for (const [text, line] of batch.lines) {
      const content = parts.get(text)
      let result = failed
      if (content) {
        // 讀圖或排隊期間可能改過成員限制，送出前才核對。
        let people: string[] = []
        try { people = [...line.people].filter(id => this.host.allowed(group, id)) }
        catch { /* 無法判定成員權限時略過該行。 */ }
        result = people.length ? sent : blocked
        if (people.length) {
          lines.push({ parts: content, people: prefix === '-' ? people : [] })
          if (issued && !issued.has(text)) codes.push(text)
        }
      }
      result.received ??= line.received
      result.count = (result.count ?? 0) + line.count
    }
    const meta = ({ received, count }: LogMeta) => ({ group, received, prefix, count: count === 1 ? undefined : count })
    this.preparing = undefined
    this.batches.finish(batch, lines.length ? performance.now() : undefined)
    if (failed.count) void this.record(prefix === '!' ? 'imageFailed' : 'failed', meta(failed))
    if (blocked.count) void this.record('failed', meta(blocked))
    if (lines.length) this.send(lines, meta(sent), issued, codes)
    this.dispatch()
  }

  private send(lines: ReplyLine[], meta: LogMeta & { group: string }, issued: Set<string> | undefined, codes: string[]) {
    // 每筆送出只接受一次結果，換號、停用或已逾時均忽略晚到的回執。
    const finish = (result: SendResult) => {
      if (!this.receipts.delete(timer)) return
      clearTimeout(timer)
      if (result === 'accepted' && issued) for (const command of codes) issued.add(command)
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
    if (!this.pending && !sameSelection(this.saved, this.monitor.active)) this.failed = this.saved
    this.view = deliver
    this.publish()
  }

  detach(release: boolean) {
    this.generation++
    this.view = undefined
    if (release) this.background = false
  }

  async apply(selection: GroupSelection) {
    if (this.closed || this.configError || this.pending) return
    const storedAlready = sameSelection(selection, this.saved)
    if (storedAlready && sameSelection(selection, this.monitor.active) && !(this.failed && sameSelection(selection, this.failed))) return
    this.pending = true
    this.failed = undefined
    this.publish()
    let saved = false
    try {
      const stored = storedAlready ? await this.services.config.read() : await this.services.config.save(selection)
      if (this.closed) return
      this.saved = stored
      if (!sameSelection(stored, selection)) throw Error('設定已變更')
      saved = true
      this.reconcile(stored)
      await this.record('saved')
    } catch (error) {
      if (this.closed) return
      this.failed = selection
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
    this.loadingTable = this.load('-', initial).finally(() => { this.loadingTable = undefined })
    this.publish()
    return this.loadingTable
  }

  replyRules() { return this.replies.list() }

  async applyReplies(rules: ReplyRule[]): Promise<ReplyIssue[]> {
    const state = this.replies
    if (this.closed || state.pending || state.error) throw Error()
    if (sameRules(state.list(), rules)) return []
    state.pending = true
    this.publish()
    try {
      const issues = await this.services.replies.save(rules)
      if (issues.length || this.closed) return issues
      await this.load('!', false)
      if (state.error) throw Error()
      return []
    } catch (error) {
      if (!this.closed && !state.error) {
        const reason = (error as Error).message
        if (reason.startsWith('自動回覆檔')) {
          state.error = reason
          state.clear()
          this.cancelQueue('!')
        }
        await this.record('repliesSaveFailed')
      }
      throw error
    } finally {
      state.pending = false
      this.publish()
    }
  }

  private async load(prefix: Prefix, initial: boolean) {
    this.cancelQueue(prefix)
    if (prefix === '-') {
      this.batches.resetIssued()
      await this.table.load(() => this.services.readTable())
      if (this.closed) return
      if (this.table.state.status === 'ready') {
        await this.record(initial ? 'loaded' : 'reloaded', { count: this.table.state.last?.count })
      } else await this.record(initial ? 'loadFailed' : 'reloadFailed')
      return
    }
    this.replies.clear()
    try {
      const rules = await this.services.replies.read()
      if (this.closed) return
      this.replies.replace(rules)
      if (!initial) await this.record('repliesSaved')
    } catch (error) {
      if (this.closed) return
      this.replies.error = (error as Error).message
      await this.record('repliesLoadFailed')
    }
  }

  snapshot(): Snapshot {
    const m = this.monitor, unsaved = this.services.journal.missing
    return {
      version: this.services.version, updated: Date.now(), qq: m.qq, loading: m.loading,
      groups: m.rows(this.saved), saved: this.saved, active: m.active, watching: m.watching,
      configError: this.configError, pending: this.pending, failed: this.failed,
      chats: m.chats(), table: this.table.state, replies: this.replies.state, logError: !!unsaved.length,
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
    this.replies.clear()
    await Promise.all([this.services.config.idle(), this.services.replies.idle()])
    await this.services.journal.write('stop')
  }
}
