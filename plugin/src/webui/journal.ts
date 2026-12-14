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
  const dialog = find<HTMLDialogElement>('dialog')
  const all = find<HTMLButtonElement>('#all')
  const search = find<HTMLInputElement>('#search')
  let state: Snapshot
  let online = false
  let names = new Map<string, string>()
  let revision = 0
  let disposed = false

  function panel(full: boolean) {
    const root = full ? 'dialog ' : '.activity '
    const scope = find<HTMLSelectElement>(root + '.scope')
    const date = find<HTMLInputElement>(root + '.date')
    const banner = find(root + '.write-error')
    const target = find(full ? 'tbody' : '.events')
    const scroll = full ? find('.archive') : target
    const clear = el('button', '', 'reset')
    clear.type = 'button'
    clear.setAttribute('aria-label', '清除時間篩選')
    clear.append(icon('x'))
    date.after(clear)
    let request = 0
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
        find('dialog table').hidden = !rows.length && !missing.length
        find('#none').hidden = !!rows.length
        find('#none').textContent = empty
        find('#count').textContent = (state.logError ? '原有紀錄 ' : '共 ') + rows.length + ' 筆'
      } else if (!rows.length) content.append(el('p', empty, 'empty'))
      target.replaceChildren(content)
      scroll.scrollTop = reset ? 0 : old
    }

    async function refresh(reset = false) {
      window.clearTimeout(timer)
      if (disposed || !online || state.logError || (full && !dialog.open)) return
      const id = ++request
      const query: LogQuery = { full }
      if (scope.value) query.group = scope.value
      if (full && search.value.trim()) query.search = search.value.trim()
      if (date.value) {
        const start = new Date(date.value + 'T00:00:00')
        query.from = start.getTime()
        query.to = start.setDate(start.getDate() + 1) - 1
      }
      try {
        const result = await api.logs(query)
        if (disposed || id !== request) return
        rows = result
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
        ++request
        window.clearTimeout(timer)
        if (state.logError && (!full || dialog.open)) draw(!keep)
      } else void refresh()
    }

    function cancel() {
      ++request
      window.clearTimeout(timer)
      if (full) {
        rows = []
        target.replaceChildren()
      }
    }

    if (full) search.oninput = () => {
      ++request
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { void refresh(true) }, 160)
    }
    scope.onchange = () => { void refresh(true) }
    date.onchange = () => {
      date.classList.toggle('filtered', !!date.value)
      void refresh(true)
    }
    clear.onclick = event => {
      event.preventDefault()
      date.value = ''
      date.classList.remove('filtered')
      void refresh(true)
    }
    return { scope, date, update, refresh, cancel }
  }

  const recent = panel(false)
  const archive = panel(true)
  all.onclick = () => {
    search.value = ''
    archive.scope.value = recent.scope.value
    archive.date.value = recent.date.value
    archive.date.classList.toggle('filtered', !!archive.date.value)
    dialog.showModal()
    void archive.refresh(true)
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
      const unchanged = online === connected && state?.logRevision === snapshot.logRevision
        && state.logError === snapshot.logError && !snapshot.logError
        && JSON.stringify(state.groups) === JSON.stringify(snapshot.groups)
      const keep = state?.logError
      state = snapshot
      online = connected
      if (unchanged) return
      ++revision
      names = new Map(state.groups.map(g => [g.id, g.name || g.id]))
      all.disabled = search.disabled = !connected || state.logError
      if (!all.disabled) void refreshGroups(revision)
      recent.update(keep)
      archive.update(keep)
    },
    dispose() {
      disposed = true
      dialog.close()
      recent.cancel()
      archive.cancel()
    },
  }
}
