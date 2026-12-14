import { sameSelection, selectedIds, type Dashboard, type GroupRow, type GroupSelection, type Snapshot } from '../contracts.js'
import { byNumber, el, icon, portrait, type Find } from './view.js'

export function selection(find: Find, api: Dashboard) {
  const list = find('.list')
  const empty = find('#empty')
  const search = find<HTMLInputElement>('.search input')
  const feedback = find('#feedback')
  const retry = find<HTMLButtonElement>('#retry-list')
  const cancel = find<HTMLButtonElement>('#cancel')
  const apply = find<HTMLButtonElement>('#apply')
  const fields = new Map<string, {
    row: HTMLElement; name: string; replies: HTMLInputElement; codes: HTMLInputElement
  }>()
  let state: Snapshot
  let draft: GroupSelection
  let online = false
  let rowsKey = ''
  let success: number | undefined
  let pending: { selection: GroupSelection; waiting: boolean } | undefined
  let failed: GroupSelection | undefined
  let disposed = false

  function draw() {
    const waiting = pending?.waiting ?? state.pending
    const replies = new Set(draft.replies)
    const codes = new Set(draft.codes)
    let count = 0
    for (const [id, boxes] of fields) {
      boxes.replies.disabled = boxes.codes.disabled = waiting
      boxes.replies.checked = replies.has(id)
      boxes.codes.checked = codes.has(id)
      if (boxes.replies.checked || boxes.codes.checked) count++
    }
    const again = failed && sameSelection(draft, failed)
    const error = state.configError || (again ? '套用失敗，請重試。' : '')
    feedback.className = error ? 'bad' : success ? 'ok' : ''
    feedback.textContent = error || (waiting ? '套用中' : success ? '已生效' : count ? '' : '尚未選擇追蹤群組')
    find('#amount').textContent = '已選 ' + count + ' / ' + fields.size
    find('#apply span').textContent = again ? '重試' : '套用'
    find('#apply svg').toggleAttribute('hidden', !!again)
    const unchanged = !again && sameSelection(draft, state.active) && sameSelection(draft, state.saved)
    apply.disabled = !online || !!state.configError || !!pending || state.pending || unchanged
    cancel.disabled = state.pending && !pending
    retry.disabled = !online
  }

  function clearSuccess() {
    if (success) window.clearTimeout(success)
    success = undefined
  }

  function filter() {
    const query = search.value.trim().toLowerCase()
    let visible = 0
    for (const [id, { row, name }] of fields) {
      row.hidden = !id.includes(query) && !name.includes(query)
      if (!row.hidden) visible++
    }
    empty.hidden = !!visible || (!fields.size && (state.qq !== 'online' || state.loading !== 'idle'))
  }

  function renderRows() {
    const groups = new Map(state.groups.map(g => [g.id, g]))
    for (const id of selectedIds(draft)) {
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
    const row = el('div', '', 'group')
    const identity = el('div', '', 'identity')
    identity.title = name ? name + ' · ' + id : id
    const titles = el('div', '', 'titles')
    if (name) titles.append(el('b', name))
    titles.append(el('small', id, name ? '' : 'number-only'))
    identity.append(portrait(group), titles)
    if (restricted || absent) {
      const status = el('span', restricted ? '宿主限制' : '不在此群', 'status ' + (restricted ? 'restricted' : 'left'))
      status.prepend(icon(restricted ? 'warn' : 'minus'))
      identity.append(status)
    }
    row.append(identity)

    function choice(key: keyof GroupSelection, title: string) {
      const label = el('label', '', 'choice')
      label.title = title
      const box = el('input')
      box.type = 'checkbox'
      box.name = key
      box.setAttribute('aria-label', identity.title + ' ' + title)
      box.onchange = () => {
        clearSuccess()
        // 只替換改過的一欄，保留已送出的清單供重連核對。
        const ids = draft[key]
        draft = { ...draft, [key]: box.checked ? [...ids, id].sort(byNumber) : ids.filter(value => value !== id) }
        draw()
      }
      label.append(box, icon('check'))
      row.append(label)
      return box
    }
    fields.set(id, {
      row, name: name?.toLowerCase() ?? '',
      replies: choice('replies', '自動回覆'), codes: choice('codes', '自動發碼'),
    })
    return row
  }

  // 套用與斷線後的核對共用收尾。取消等待只允許繼續編輯，絕不重送。
  function settle() {
    if (!pending || state.pending || !online) return
    const { selection, waiting } = pending
    pending = undefined
    if (!sameSelection(selection, state.active) || state.failed && sameSelection(selection, state.failed)) {
      failed = selection
    } else if (waiting && sameSelection(draft, selection)) {
      success = window.setTimeout(() => { success = undefined; draw() }, 3000)
    }
  }

  search.oninput = filter
  retry.onclick = () => { void api.refresh().catch(() => {}) }
  cancel.onclick = () => {
    clearSuccess()
    if (pending?.waiting) pending.waiting = false
    else {
      draft = state.active
      renderRows()
    }
    draw()
  }
  apply.onclick = async () => {
    if (apply.disabled || pending) return
    clearSuccess()
    failed = undefined
    const sent = { selection: draft, waiting: true }
    pending = sent
    draw()
    try {
      await api.apply(sent.selection)
      if (pending === sent && !disposed) {
        settle()
        draw()
      }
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
      if (!draft || (completed && !pending)) draft = state.active
      if (!pending && (state.failed || !failed || sameSelection(failed, state.active))) failed = state.failed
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
