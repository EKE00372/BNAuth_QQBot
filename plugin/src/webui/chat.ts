import type { Chat, Snapshot } from '../contracts.js'
import { chatLimit } from '../contracts.js'
import { byNumber, clock, el, options, portrait, type Find } from './view.js'

function chatLine(message: Chat) {
  const row = el('div', '', 'line')
  const content = el('p')
  for (const part of message.text.split(/(\[(?:圖片|檔案|語音)\])/)) {
    content.append(/^\[(圖片|檔案|語音)\]$/.test(part) ? el('span', part, 'media') : part)
  }
  const hash = Array.from(message.nickname).reduce((n, letter) => (31 * n + letter.charCodeAt(0)) >>> 0, 0)
  const color = ['iris', 'teal', 'rose', 'blue'][hash % 4]
  row.append(el('time', clock(message.time)), el('b', message.nickname, color), content)
  return row
}

export function conversation(find: Find) {
  const menu = find<HTMLSelectElement>('#group')
  const pane = find('.messages')
  let state: Snapshot
  let groupKey = ''
  let current = ''
  let history = ''
  let follow = true
  const observer = new ResizeObserver(() => {
    if (follow) pane.scrollTop = pane.scrollHeight
  })
  observer.observe(pane)
  pane.onscroll = () => {
    follow = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 2
  }

  function draw(force = false) {
    const changed = current !== menu.value
    current = menu.value
    const rows = state.chats[current] ?? []
    const selected = state.active.replies.length > 0 || state.active.codes.length > 0
    const key = JSON.stringify([selected, rows])
    if (!force && !changed && history === key) return
    if (changed) follow = true
    history = key
    const old = pane.scrollTop
    const empty = current ? '尚無新訊息' : selected ? '目前沒有可監看的群組' : '尚未選擇追蹤群組'
    if (rows.length) pane.replaceChildren(...rows.map(chatLine))
    else pane.replaceChildren(el('p', empty, 'empty'))
    pane.scrollTop = follow ? pane.scrollHeight : old
  }

  function showGroup() {
    find('.pick').hidden = !menu.value
    const group = state.groups.find(g => g.id === menu.value) ?? { id: menu.value, name: '' }
    menu.title = group.name ? group.name + ' · ' + group.id : group.id
    find('#avatar').replaceChildren(portrait(group))
    draw()
  }

  menu.onchange = showGroup
  return {
    update(snapshot: Snapshot, reconnect: boolean) {
      state = snapshot
      const key = JSON.stringify([state.watching, state.groups])
      if (groupKey !== key) {
        groupKey = key
        options(menu, [...state.watching].sort(byNumber), new Map(state.groups.map(g => [g.id, g.name || g.id])))
        showGroup()
      } else draw(reconnect)
    },
    live(group: string, message: Chat, cached: boolean) {
      if (cached) {
        const rows = state.chats[group] ??= []
        rows.push(message)
        if (rows.length > chatLimit) rows.shift()
        if (group === current) draw()
        return
      }
      if (group !== current) return
      // 缺 ID 的訊息只附加至目前畫面，下一次讀取群聊暫存時不回放。
      pane.querySelector('.empty')?.remove()
      pane.append(chatLine(message))
      if (follow) pane.scrollTop = pane.scrollHeight
    },
    dispose() { observer.disconnect() },
  }
}
