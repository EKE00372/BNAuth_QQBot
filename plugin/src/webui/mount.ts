import { botTitle, type Dashboard, type Snapshot, type TableState } from '../contracts.js'
import { conversation } from './chat.js'
import { selection } from './groups.js'
import { journal } from './journal.js'
import { replies } from './replies.js'
import { layout } from './layout.js'
import { clock, el, type Find } from './view.js'
import css from './dashboard.css'

function tableStatus(find: Find, table: TableState) {
  const busy = table.status === 'loading'
  const failed = table.status === 'error'
  const last = table.last
  find('.path span').textContent = table.path
  find('.loaded').className = busy ? 'loaded busy' : failed ? 'loaded failed' : 'loaded'
  find('#state').textContent = busy ? '載入中' : failed
    ? last ? '重新載入失敗，資料表已停用。' : '資料表未載入'
    : '已載入 ' + last?.count + ' 筆'
  find('.table .stamp').hidden = !last
  if (last) {
    find('#last').textContent = failed ? '上次成功 ' + last.count + ' 筆 ·' : '上次成功載入'
    find('.table time').textContent = clock(last.time, true)
  }
  const detail = find('.detail-error')
  detail.hidden = !failed
  detail.textContent = table.errors.join('\n')
}

export function mount(root: HTMLElement, api: Dashboard): () => void {
  // 宿主可以在同一節點重掛頁面。每次建立獨立樣式及事件的作用範圍。
  const host = el('div')
  const shadow = host.attachShadow({ mode: 'open' })
  const style = el('style', css)
  const status = el('p', '連線中')
  status.id = 'unavailable'
  status.role = 'status'
  shadow.innerHTML = layout
  shadow.prepend(style, status)
  root.replaceChildren(host)
  // Desktop 常規頁面上方另有宿主標題。獨立視圖則可使用整個視窗。
  const top = host.getBoundingClientRect().top
  if (top > 0) host.style.setProperty('--host-gap', Math.ceil(top + 12) + 'px')
  const find: Find = <T extends HTMLElement>(selector: string) => shadow.querySelector<T>(selector)!
  const sheet = find('main')
  sheet.hidden = true
  const [qq, plugin, page] = shadow.querySelectorAll<HTMLElement>('.lamp')
  const reload = find<HTMLButtonElement>('#reload')
  const groups = selection(find, api)
  const chat = conversation(find)
  const logs = journal(find, api)
  const rules = replies(find, api)
  let state: Snapshot | undefined
  let connected = false
  let disposed = false
  let reloading = false

  function lamp(node: HTMLElement, label: string, tone = '') {
    node.textContent = label
    node.className = ('lamp ' + tone).trim()
  }

  function draw(snapshot: Snapshot, online: boolean) {
    if (disposed) return
    const reconnect = !!state && !connected && online
    state = snapshot
    connected = online
    status.hidden = true
    sheet.hidden = false
    find('#version').textContent = 'v' + state.version
    const qqStatus = { online: '已連線', offline: '尚未連線', disconnected: '連線中斷' }
    lamp(qq, online ? qqStatus[state.qq] : '未知',
      online && state.qq === 'online' ? '' : online && state.qq === 'disconnected' ? 'bad' : 'dim')
    lamp(plugin, online ? '正常' : '未知', online ? '' : 'dim')
    lamp(page, online ? '已連線' : '連線中斷', online ? '' : 'bad')
    find('.health time').textContent = clock(state.updated)
    groups.update(state, online)
    chat.update(state, reconnect)
    logs.update(state, online)
    rules.update(state.replies, online)
    tableStatus(find, state.table)
    reload.disabled = !online || reloading || state.table.status === 'loading'
  }

  reload.onclick = async () => {
    if (reload.disabled) return
    reloading = reload.disabled = true
    try {
      await api.reload()
    } catch {
      // 重連時由後端還原實際的載入結果。
    } finally {
      reloading = false
      reload.disabled = !connected || state?.table.status === 'loading'
    }
  }

  function release() {
    if (disposed) return
    disposed = true
    groups.dispose()
    logs.dispose()
    rules.dispose()
    chat.dispose()
  }
  const unsubscribe = api.subscribe(event => {
    if (disposed) return
    switch (event.type) {
      case 'state': draw(event.state, true); break
      case 'live':
        if (connected && state) {
          state.updated = event.updated
          find('.health time').textContent = clock(state.updated)
          chat.live(event.group, event.chat, event.cached)
        }
        break
      case 'disconnected':
        if (state) draw(state, false)
        else status.textContent = '監看頁連線中斷'
        break
      case 'occupied':
        release()
        status.hidden = false
        status.textContent = botTitle + ' 後台已開啟。'
        shadow.replaceChildren(style, status)
        break
    }
  })
  return () => {
    release()
    unsubscribe()
    host.remove()
  }
}
