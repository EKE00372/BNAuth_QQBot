import type { Coordinator, Services } from '../coordinator.js'
import type { LogQuery, Notice } from '../contracts.js'
import { groupSelection } from './files.js'
import { isReplyRuleList } from '../unattended/replies.js'

export const prefix = '/api/bnauth-qqbot'
const reply = (data: unknown = null) => Response.json({ success: true, data })
const refuse = (status = 409) => Response.json({ success: false }, { status })
const encoder = new TextEncoder()

// 單一串流代表目前頁面。短暫斷線只解除訂閱，保留所有權及既有暫存。
export class Page {
  private owner?: string
  private browser: string | null = null
  private watchId: string | null = null
  private stream?: ReadableStreamDefaultController<Uint8Array>
  private disconnectedAt = 0
  private ping?: NodeJS.Timeout
  private closed = false
  private revision = 0

  constructor(private readonly app: Coordinator, private readonly services: Services) {}

  private disconnect(release: boolean) {
    clearInterval(this.ping)
    const channel = this.stream
    this.stream = undefined
    try { channel?.close() } catch { /* 已由瀏覽器關閉。 */ }
    this.app.detach(release)
    if (release) this.owner = undefined
    else this.disconnectedAt = performance.now()
  }

  private watch(id: string, request: Request) {
    const browser = request.headers.get('x-qqbot-browser')
    if (this.owner && this.owner !== id) {
      // 同一瀏覽器已釋放分頁鎖才可重開。其他瀏覽器不能接管收匣中的頁面。
      const reopened = browser && browser === this.browser
      if (this.stream || (!reopened && (this.app.suspended || performance.now() - this.disconnectedAt < 15_000))) return refuse()
      this.disconnect(true)
    }
    if (this.stream) this.disconnect(false)
    this.owner = id
    this.browser = browser
    this.watchId = request.headers.get('x-qqbot-watch')
    let channel: ReadableStreamDefaultController<Uint8Array>
    let pending = false
    const end = () => { if (this.stream === channel) this.disconnect(false) }
    const data = new ReadableStream<Uint8Array>({
      start: controller => { channel = this.stream = controller },
      pull: () => {
        // 串流塞住時不累積訊息。恢復讀取後，以當下的完整暫存一次補齊所有群。
        if (pending && this.stream === channel && !this.app.suspended) {
          pending = false
          send({ type: 'state', state: this.app.snapshot() })
        }
      },
      cancel: end
    })
    request.signal.addEventListener('abort', end, { once: true })
    const send = (notice?: Notice) => {
      if (this.stream !== channel) return
      if (!channel.desiredSize) {
        if (notice?.type === 'state' || (notice?.type === 'live' && notice.cached)) pending = true
        return
      }
      const message = notice ? JSON.stringify({ revision: ++this.revision, notice }) : ''
      try { channel.enqueue(encoder.encode(message + '\n')) } catch { end() }
    }
    this.ping = setInterval(send, 15000)
    void this.app.open(send, () => this.stream === channel, request.headers.get('x-qqbot-hidden') === '1').catch(end)
    return new Response(data, { headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no'
    } })
  }

  async fetch(request: Request): Promise<Response> {
    if (this.closed || request.method !== 'POST') return refuse(404)
    const path = new URL(request.url).pathname
    const id = request.headers.get('x-qqbot-page')
    if (!id || !/^[a-f0-9]{32}$/.test(id)) return refuse(400)
    if (path === prefix + '/watch') return this.watch(id, request)
    if (id !== this.owner) return refuse()
    if (path === prefix + '/close') { this.disconnect(true); return reply() }
    // 凍結通知可能在串流中斷後才到，還原重連後則忽略上一條串流的通知。
    if (path === prefix + '/suspend') {
      if (this.watchId && request.headers.get('x-qqbot-watch') === this.watchId) this.app.suspend()
      return reply()
    }
    const channel = this.stream
    if (!channel) return refuse()
    let input: unknown
    try { input = await request.json() } catch { return refuse(400) }
    if (this.stream !== channel) return refuse()
    try {
      switch (path) {
        case prefix + '/apply': await this.app.apply(groupSelection(input)); break
        case prefix + '/rules': return reply(this.app.replyRules())
        case prefix + '/images': {
          const names = await this.services.replies.images()
          return this.stream === channel ? reply(names) : refuse()
        }
        case prefix + '/replies': {
          const rules = (input as { rules?: unknown } | null)?.rules
          if (!isReplyRuleList(rules)) return refuse(400)
          const issues = await this.app.applyReplies(rules)
          return this.stream === channel ? reply(issues) : refuse()
        }
        case prefix + '/refresh': await this.app.refresh(); break
        case prefix + '/reload': await this.app.reload(); break
        case prefix + '/groups':
        case prefix + '/logs': {
          if (this.services.journal.missing.length) return refuse(503)
          const result = path.endsWith('/groups') ? await this.services.journal.groups()
            : await this.services.journal.query((input ?? {}) as LogQuery)
          return this.stream === channel ? reply(result) : refuse()
        }
        default: return refuse(404)
      }
      if (this.stream !== channel) return refuse()
      return reply({ revision: ++this.revision, notice: { type: 'state', state: this.app.snapshot() } })
    } catch { return refuse(500) }
  }

  dispose() {
    this.closed = true
    this.disconnect(true)
  }
}
