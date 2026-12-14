import type { Dashboard, GroupRow, Snapshot } from '../contracts.js'
import { byNumber, el, icon, portrait, type Find } from './view.js'

function same(ids: Set<string>, other: string[]) {
  return ids.size === other.length && other.every(id => ids.has(id))
}

export function selection(find: Find, api: Dashboard) {
  const list = find('.list')
  const empty = find('#empty')
  const search = find<HTMLInputElement>('.search input')
  const feedback = find('#feedback')
  const retry = find<HTMLButtonElement>('#retry-list')
  const cancel = find<HTMLButtonElement>('#cancel')
  const apply = find<HTMLButtonElement>('#apply')
  const fields = new Map<string, HTMLInputElement>()
  let state: Snapshot
  let draft: Set<string>
  let online = false
  let rowsKey = ''
  let success: number | undefined
  let pending: { ids: Set<string>; waiting: boolean } | undefined
  let failed: string[] | undefined
  let disposed = false

  function draw() {
    const waiting = pending?.waiting ?? state.pending
    const again = failed && same(draft, failed)
    const error = state.configError || (again ? '套用失敗，請重試。' : '')
    feedback.className = error ? 'bad' : success ? 'ok' : ''
    feedback.textContent = error || (waiting ? '套用中' : success ? '已生效' : draft.size ? '' : '尚未選擇追蹤群組')
    find('#amount').textContent = '已選 ' + draft.size + ' / ' + fields.size
    find('#apply span').textContent = again ? '重試' : '套用'
    find('#apply svg').toggleAttribute('hidden', !!again)
    const unchanged = !again && same(draft, state.active) && same(draft, state.saved)
    apply.disabled = !online || !!state.configError || !!pending || state.pending || unchanged
    cancel.disabled = state.pending && !pending
    retry.disabled = !online
    for (const [id, box] of fields) {
      box.disabled = waiting
      box.checked = draft.has(id)
    }
  }

  function clearSuccess() {
    if (success) window.clearTimeout(success)
    success = undefined
  }

  function filter() {
    const query = search.value.trim().toLowerCase()
    let visible = 0
    for (const [id, box] of fields) {
      const row = box.parentElement!
      row.hidden = !id.includes(query) && !box.value.toLowerCase().includes(query)
      if (!row.hidden) visible++
    }
    empty.hidden = !!visible || (!fields.size && (state.qq !== 'online' || state.loading !== 'idle'))
  }

  function renderRows() {
    const groups = new Map(state.groups.map(g => [g.id, g]))
    for (const id of draft) {
      if (!groups.has(id)) groups.set(id, { id, restricted: false, absent: state.qq === 'online' && state.loading === 'idle' })
    }
    const key = JSON.stringify([state.qq, state.loading, ...groups.values()])
    if (key === rowsKey) return
    rowsKey = key
    const oldScroll = list.scrollTop
    fields.clear()
    const rows = Array.from(groups.values()).sort((a, b) => byNumber(a.id, b.id)).map(groupRow)
    list.replaceChildren(...rows, empty)
    filter()
    list.scrollTop = oldScroll
  }

  function groupRow(group: GroupRow) {
    const { id, name, restricted, absent } = group
    const label = el('label', '', 'group')
    label.title = name ? name + ' · ' + id : id
    const box = el('input')
    box.type = 'checkbox'
    box.value = name || ''
    box.onchange = () => {
      clearSuccess()
      if (box.checked) draft.add(id)
      else draft.delete(id)
      draw()
    }
    fields.set(id, box)
    label.append(box, portrait(group))
    if (name) label.append(el('b', name))
    label.append(el('small', id, name ? '' : 'number-only'))
    if (restricted || absent) {
      const status = el('span', restricted ? '宿主限制' : '不在此群', 'status ' + (restricted ? 'restricted' : 'left'))
      status.prepend(icon(restricted ? 'warn' : 'minus'))
      label.append(status)
    }
    label.append(icon('check', 'mark'))
    return label
  }

  // 套用與斷線後的核對共用收尾。取消等待只允許繼續編輯，絕不重送。
  function settle() {
    if (!pending || state.pending || !online || disposed) return
    const { ids, waiting } = pending
    pending = undefined
    if (!same(ids, state.active) || state.failed && same(ids, state.failed)) {
      failed = [...ids]
    } else if (waiting && same(draft, [...ids])) {
      success = window.setTimeout(() => { success = undefined; draw() }, 3000)
    }
    draw()
  }

  search.oninput = filter
  retry.onclick = () => { void api.refresh().catch(() => {}) }
  cancel.onclick = () => {
    clearSuccess()
    if (pending?.waiting) pending.waiting = false
    else {
      draft = new Set(state.active)
      renderRows()
    }
    draw()
  }
  apply.onclick = async () => {
    if (apply.disabled || pending) return
    clearSuccess()
    failed = undefined
    const sent = { ids: new Set(draft), waiting: true }
    pending = sent
    draw()
    try {
      await api.apply([...sent.ids].sort(byNumber))
      if (pending === sent) settle()
    } catch {
      // 連線中斷後以重連取得的設定及生效清單為準。
    }
  }

  return {
    update(snapshot: Snapshot, connected: boolean) {
      const reconnect = !!state && !online && connected
      const completed = state?.pending && !snapshot.pending
      state = snapshot
      online = connected
      // 重開後台時跟隨上一頁的套用結果。本頁送出的操作仍由 settle 核對。
      if (!draft || (completed && !pending)) draft = new Set(state.active)
      if (!pending && (state.failed || !failed || same(new Set(failed), state.active))) failed = state.failed
      retry.hidden = state.loading !== 'error' || state.qq !== 'online'
      find('#groups-state').textContent = state.qq === 'offline' ? '尚未連線'
        : state.qq === 'disconnected' ? '連線中斷' : state.loading === 'loading' ? '載入中' : ''
      renderRows()
      if (reconnect || completed) settle()
      draw()
    },
    dispose() {
      disposed = true
      clearSuccess()
    },
  }
}
