import { createElement, useEffect, useRef } from 'react'
import type { WebUIContext } from '@luckylillia-dev/plugin-sdk/webui'
import { botTitle } from '../contracts.js'
import { connect } from './connect.js'
import { mount } from './mount.js'

declare const __VERSION__: string

export default function apply(ctx: WebUIContext) {
  function Home() {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => mount(ref.current!, connect(ctx)), [])
    return createElement('div', { ref, 'data-qqbot-version': __VERSION__, style:{ width: '100%', minWidth: 0 } })
  }
  ctx.page({ id:'home', title:botTitle, icon:'messages-square', component:Home })
}
