import type { Dashboard, LogEntry, LogQuery, Snapshot } from '../contracts.js'
import { byNumber, clock, el, icon, options, type Find } from './view.js'

function tone(result: string) {
  if (/失敗/.test(result)) return 'bad'
  if (/不明|中斷/.test(result)) return 'warn'
  if (/停止/.test(result)) return 'dim'
  if (/收到/.test(result)) return 'note'
  return 'ok'
}

function summary(row: LogEntry) {
  return [
    row.received == null ? '' : clock(row.received) + ' 收到。',
    row.count == null ? '' : '共合併 ' + row.count + ' 筆。',
    row.detail,
  ].filter(Boolean).join('')
}

function record(row: LogEntry, full: boolean, names: Map<string, string>) {
  const color = tone(row.result)
  const source = row.group && names.get(row.group) || row.source
  if (full) {
    const tr = el('tr')
    const cell = el('td', source)
    if (row.group && source !== row.group) cell.append(el('small', row.group))
    tr.append(el('td', clock(row.time, true)), cell, el('td', row.stage),
      el('td', row.result, color), el('td', summary(row)))
    return tr
  }
  const line = el('div', '', 'entry')
  const result = el('span', row.result, 'result ' + color)
  result.prepend(icon({ ok: 'tick', warn: 'warn', bad: 'err', note: 'info', dim: 'minus' }[color]))
  line.append(el('time', clock(row.time)), el('span', source, 'source'), result)
  line.title = [clock(row.time, true), source, row.group, row.stage, summary(row)].filter(Boolean).join(' · ')
  return line
}

export function journal(find: Find, api: Dashboard) {
  const dialog = find<HTMLDialogElement>('#history')
  const all = find<HTMLButtonElement>('#all')
  const search = find<HTMLInputElement>('#search')
  let state: Snapshot
  let online = false
  let names = new Map<string, string>()
  let revision = 0
  let disposed = false
  let scheduled: number | undefined
  let reading: Promise<unknown> | undefined

  function panel(full: boolean) {
    const root = full ? '#history ' : '.activity '
    const scope = find<HTMLSelectElement>(root + '.scope')
    const date = find<HTMLInputElement>(root + '.date')
    const banner = find(root + '.write-error')
    const target = find(full ? '#history tbody' : '.events')
    const scroll = full ? find('.archive') : target
    const clear = el('button', '', 'reset')
    clear.type = 'button'
    clear.setAttribute('aria-label', '清除時間篩選')
    clear.append(icon('x'))
    date.after(clear)
    let request = 0
    let queued: 'reset' | 'keep' | undefined
    let rows: LogEntry[] = []
    let error = false
    let timer: number | undefined

    function draw(reset = false) {
      const missing = state.logError ? state.unsaved : []
      const old = scroll.scrollTop
      const content = document.createDocumentFragment()
      if (missing.length) {
        const extra = missing.map(row => record(row, full, names))
        if (full) {
          for (const tr of extra) tr.className = 'pending'
          const divider = el('tr', '', 'separator')
          const cell = el('td', '原有紀錄')
          cell.colSpan = 5
          divider.append(cell)
          content.append(...extra, divider)
        } else {
          const wrap = el('div', '', 'unwritten')
          wrap.append(...extra)
          content.append(wrap, el('div', '原有紀錄', 'divider'))
        }
      }
      for (const row of rows) content.append(record(row, full, names))
      const empty = error ? '日誌讀取失敗' : '查無處理紀錄'
      if (full) {
        find('#history table').hidden = !rows.length && !missing.length
        find('#none').hidden = !!rows.length
        find('#none').textContent = empty
        find('#count').textContent = (state.logError ? '原有紀錄 ' : '共 ') + rows.length + ' 筆'
      } else if (!rows.length) content.append(el('p', empty, 'empty'))
      target.replaceChildren(content)
      scroll.scrollTop = reset ? 0 : old
    }

    function read() {
      const query: LogQuery = { full }
      if (scope.value) query.group = scope.value
      if (full && search.value.trim()) query.search = search.value.trim()
      if (date.value) {
        const start = new Date(date.value + 'T00:00:00')
        query.from = start.getTime()
        query.to = start.setDate(start.getDate() + 1) - 1
      }
      return api.logs(query)
    }

    function invalidate() {
      ++request
      queued = undefined
      window.clearTimeout(timer)
      timer = undefined
    }

    function change() {
      invalidate()
      queued = 'reset'
      void flush()
    }

    function queueUpdate() {
      if (timer === undefined) queued ??= 'keep'
    }

    async function refresh(shared?: Promise<LogEntry[]>) {
      if (!queued) return
      const reset = queued === 'reset'
      queued = undefined
      const id = request
      try {
        const result = await (shared ?? read())
        if (disposed || id !== request) return
        rows = shared && !full ? result.slice(0, 10) : result
        error = false
      } catch {
        if (disposed || id !== request) return
        rows = []
        error = true
      }
      draw(reset)
    }

    function update(keep = false) {
      const disabled = !online || state.logError
      scope.disabled = date.disabled = clear.disabled = disabled
      banner.hidden = !state.logError
      find(root + '.write-error small').textContent = '未寫入 ' + state.unsaved.length + ' 筆'
      if (disabled) {
        invalidate()
        if (state.logError && (!full || dialog.open)) draw(!keep)
      }
    }

    function cancel() {
      invalidate()
      if (full) {
        rows = []
        target.replaceChildren()
      }
    }

    if (full) search.oninput = () => {
      invalidate()
      timer = window.setTimeout(change, 160)
    }
    scope.onchange = change
    date.onchange = () => {
      date.classList.toggle('filtered', !!date.value)
      change()
    }
    clear.onclick = event => {
      event.preventDefault()
      date.value = ''
      date.classList.remove('filtered')
      change()
    }
    return { scope, date, update, read, refresh, cancel, change, queueUpdate, get pending() { return !!queued } }
  }

  const recent = panel(false)
  const archive = panel(true)
  // 後端讀寫共用佇列。查詢完成後才讀取兩欄最新條件，相同時只查一次。
  async function flush() {
    if (reading || disposed || !online || state.logError) return
    const full = dialog.open && archive.pending
    if (!recent.pending && !full) return
    const same = recent.pending && full && !search.value.trim()
      && archive.scope.value === recent.scope.value && archive.date.value === recent.date.value
    const shared = same ? archive.read() : undefined
    const batch = reading = Promise.all([recent.refresh(shared), full && archive.refresh(shared)])
    await batch
    if (reading !== batch) return
    reading = undefined
    void flush()
  }

  function refreshLogs() {
    scheduled = undefined
    recent.queueUpdate()
    if (dialog.open) archive.queueUpdate()
    void flush()
  }

  all.onclick = () => {
    search.value = ''
    archive.scope.value = recent.scope.value
    archive.date.value = recent.date.value
    archive.date.classList.toggle('filtered', !!archive.date.value)
    dialog.showModal()
    archive.change()
  }
  find('#close').onclick = () => dialog.close()
  dialog.onclose = archive.cancel

  async function refreshGroups(id: number) {
    const ids = await api.logGroups().catch(() => [])
    if (id !== revision || disposed) return
    for (const { scope } of [recent, archive]) {
      const choices = new Set([...ids, ...names.keys()])
      if (scope.value) choices.add(scope.value)
      options(scope, [...choices].sort(byNumber), names, true)
    }
  }

  return {
    update(snapshot: Snapshot, connected: boolean) {
      const sameView = online && connected && !state.logError && !snapshot.logError
        && JSON.stringify(state.groups) === JSON.stringify(snapshot.groups)
      const changed = state?.logRevision !== snapshot.logRevision
      const keep = state?.logError
      state = snapshot
      online = connected
      if (sameView) {
        // 合併接收、回覆等相鄰紀錄。連續收訊也不延後已排定的更新。
        if (changed) scheduled ??= window.setTimeout(refreshLogs, 80)
        return
      }
      window.clearTimeout(scheduled)
      scheduled = undefined
      ++revision
      names = new Map(state.groups.map(g => [g.id, g.name || g.id]))
      all.disabled = search.disabled = !connected || state.logError
      recent.update(keep)
      archive.update(keep)
      if (!connected) reading = undefined
      if (!all.disabled) {
        void refreshGroups(revision)
        refreshLogs()
      }
    },
    dispose() {
      disposed = true
      window.clearTimeout(scheduled)
      dialog.close()
      recent.cancel()
      archive.cancel()
    },
  }
}
