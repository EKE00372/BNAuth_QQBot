import { createElement, useEffect, useRef } from 'react'
import type { WebUIContext } from '@luckylillia-dev/plugin-sdk/webui'
import type { Dashboard, Notice } from '../contracts.js'
import { mount } from './mount.js'

declare const __VERSION__: string

type Packet = { revision: number; notice: Notice }

function connect(ctx: WebUIContext): Dashboard {
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('')
  const headers = { 'content-type':'application/json', 'x-qqbot-page':id }
  const path = '/api/bnauth-qqbot/'
  let emit: (event: Notice) => void
  let done = false, generation = 0, revision = -1
  let stream: AbortController | undefined
  let retry: number | undefined

  function dispatch(packet: Packet) {
    if (done || packet.revision <= revision) return
    revision = packet.revision
    emit(packet.notice)
  }

  async function watch() {
    if (done) return
    const local = ++generation
    revision = -1
    const controller = stream = new AbortController()
    try {
      const response = await ctx.fetch(path + 'watch', { method: 'POST', headers, signal: controller.signal })
      if (done || local !== generation) return
      if (response.status === 409) {
        done = true
        emit({ type:'occupied' })
        return
      }
      if (!response.ok || !response.body) throw Error()
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      while (!done && generation === local) {
        const { done: ended, value } = await reader.read()
        if (ended || generation !== local) break
        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop()!
        for (const line of lines) if (line) dispatch(JSON.parse(line))
      }
    } catch { /* 連線恢復後從後端取得最新狀態。 */ }
    if (done || local !== generation) return
    ++generation
    controller.abort()
    emit({ type:'disconnected' })
    retry = window.setTimeout(watch, 1500)
  }

  async function call<T>(route: string, input: unknown = null): Promise<T> {
    const local = generation
    try {
      const result = await ctx.fetch(path + route, { method:'POST', headers, body: JSON.stringify(input) })
      if (!result.ok || done || local !== generation) throw Error()
      const { data } = await result.json()
      if (done || local !== generation) throw Error()
      return data
    } catch (error) {
      if (!done && local === generation && route !== 'groups' && route !== 'logs') stream?.abort()
      throw error
    }
  }

  async function action(route: string, input?: string[]) {
    dispatch(await call<Packet>(route, input))
  }
  function close() {
    window.removeEventListener('pagehide', close)
    clearTimeout(retry)
    if (done) return
    done = true
    stream?.abort()
    void ctx.fetch(path + 'close', { method:'POST', headers, keepalive:true }).catch(() => {})
  }
  return {
    subscribe(listener) {
      emit = listener
      window.addEventListener('pagehide', close)
      void watch()
      return close
    },
    apply: ids => action('apply', ids),
    refresh: () => action('refresh'),
    reload: () => action('reload'),
    logs: query => call('logs', query),
    logGroups: () => call('groups')
  }
}

export default function apply(ctx: WebUIContext) {
  function Home() {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => mount(ref.current!, connect(ctx)), [])
    return createElement('div', { ref, 'data-qqbot-version': __VERSION__, style:{ width: '100%', minWidth: 0 } })
  }
  ctx.page({ id:'home', title:'BNAuth QQBot', icon:'messages-square', component:Home })
}
