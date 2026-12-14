import type { WebUIContext } from '@luckylillia-dev/plugin-sdk/webui'
import type { Dashboard, GroupSelection, Notice } from '../contracts.js'

type Packet = { revision: number; notice: Notice }

export function connect(ctx: WebUIContext): Dashboard {
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('')
  const headers = { 'content-type':'application/json', 'x-qqbot-page':id }
  const path = '/api/bnauth-qqbot/'
  let emit: (event: Notice) => void
  let done = false, generation = 0, revision = -1
  let stream: AbortController | undefined
  let retry: number | undefined
  let hidden = document.hidden
  let unlock: (() => void) | undefined
  let browser = ''

  // 收匣斷流時鎖仍屬於原頁。只有原頁退出後，同一瀏覽器的新頁才能以此識別重開。
  async function start() {
    const key = ctx.url?.(path) ?? path
    if (!navigator.locks) return watch()
    await navigator.locks.request(key, { ifAvailable: true }, async lock => {
      if (done) return
      if (!lock) return occupied()
      try {
        const saved = localStorage.getItem(key)
        const token = saved || crypto.randomUUID()
        if (!saved) localStorage.setItem(key, token)
        browser = token
      } catch { /* 無法使用本機儲存時只依後端判定。 */ }
      await new Promise<void>(resolve => {
        unlock = resolve
        void watch()
      })
    })
  }

  function occupied() {
    done = true
    unlock?.()
    emit({ type:'occupied' })
  }

  function dispatch(packet: Packet) {
    if (done || packet.revision <= revision) return
    revision = packet.revision
    emit(packet.notice)
  }

  // 斷流與收匣還原都先讓舊請求失效，再由新串流核對選群及日誌。
  function disconnect() {
    ++generation
    stream?.abort()
    stream = undefined
    emit({ type:'disconnected' })
  }

  async function watch() {
    if (done) return
    const local = ++generation
    revision = -1
    const controller = stream = new AbortController()
    try {
      const response = await ctx.fetch(path + 'watch', {
        method: 'POST', signal: controller.signal,
        headers: { ...headers, 'x-qqbot-watch': String(local), 'x-qqbot-hidden': hidden ? '1' : '0',
          'x-qqbot-browser': browser }
      })
      if (done || local !== generation) return
      if (response.status === 409) return occupied()
      if (!response.ok || !response.body) throw Error()
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      while (!done && generation === local) {
        const { done: ended, value } = await reader.read()
        if (ended || generation !== local) break
        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop()!
        for (const line of lines) if (line && !hidden) dispatch(JSON.parse(line))
      }
    } catch { /* 連線恢復後從後端取得最新狀態。 */ }
    if (done || local !== generation || hidden) return
    disconnect()
    retry = window.setTimeout(watch, 1500)
  }

  async function call<T>(route: string, input: unknown = null): Promise<T> {
    const local = generation
    try {
      const result = await ctx.fetch(path + route, { method:'POST', headers, body: JSON.stringify(input), signal: stream?.signal })
      if (!result.ok || done || local !== generation) throw Error()
      const { data } = await result.json()
      if (done || local !== generation) throw Error()
      return data
    } catch (error) {
      if (!done && local === generation && ['apply', 'refresh', 'reload'].includes(route)) stream?.abort()
      throw error
    }
  }

  async function action(route: string, input?: GroupSelection) {
    dispatch(await call<Packet>(route, input))
  }
  function suspend() {
    if (done || hidden) return
    hidden = true
    clearTimeout(retry)
    if (!stream) return
    void ctx.fetch(path + 'suspend', {
      method: 'POST', keepalive: true, headers: { ...headers, 'x-qqbot-watch': String(generation) }
    }).catch(() => {})
  }
  function visibility() {
    if (document.hidden) return suspend()
    if (done || !hidden) return
    hidden = false
    if (!generation) return
    if (stream) disconnect()
    void watch()
  }
  function close() {
    window.removeEventListener('pagehide', close)
    document.removeEventListener('visibilitychange', visibility)
    document.removeEventListener('freeze', suspend)
    document.removeEventListener('resume', visibility)
    clearTimeout(retry)
    if (done) return
    done = true
    unlock?.()
    stream?.abort()
    void ctx.fetch(path + 'close', { method:'POST', headers, keepalive:true }).catch(() => {})
  }
  return {
    subscribe(listener) {
      emit = listener
      window.addEventListener('pagehide', close)
      document.addEventListener('visibilitychange', visibility)
      document.addEventListener('freeze', suspend)
      document.addEventListener('resume', visibility)
      void start().catch(() => watch())
      return close
    },
    apply: selection => action('apply', selection),
    replyRules: () => call('rules'),
    images: () => call('images'),
    applyReplies: rules => call('replies', { rules }),
    refresh: () => action('refresh'),
    reload: () => action('reload'),
    logs: query => call('logs', query),
    logGroups: () => call('groups')
  }
}
