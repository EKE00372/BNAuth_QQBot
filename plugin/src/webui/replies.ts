import type { Dashboard, ReplyIssue, ReplyRule, ReplyState } from '../contracts.js'
import { commandFields, normalizeCommand, sameRules, validateRules } from '../unattended/replies.js'
import { el, icon, type Find } from './view.js'

function imagePicker(api: Dashboard, field: HTMLTextAreaElement) {
  const insert = el('button', '插入圖片', 'insert')
  insert.prepend(icon('image-icon'))
  const menu = el('div', '', 'image-options')
  menu.hidden = true
  insert.onclick = async () => {
    menu.hidden = !menu.hidden
    insert.ariaExpanded = String(!menu.hidden)
    if (menu.hidden) return
    insert.disabled = true
    menu.textContent = '載入中'
    try {
      const names = await api.images()
      menu.replaceChildren(...names.map(name => {
        const button = el('button', name)
        button.onclick = () => {
          field.setRangeText('[圖片:' + name + ']', field.selectionStart, field.selectionEnd, 'end')
          field.dispatchEvent(new Event('input'))
          menu.hidden = true
          insert.ariaExpanded = 'false'
          field.focus()
        }
        return button
      }))
      if (!names.length) menu.textContent = '請將 PNG、JPG、JPEG 或 GIF 圖片放入 images/。'
    } catch {
      menu.textContent = '圖片清單讀取失敗，請重試。'
    } finally {
      insert.disabled = false
      menu.scrollIntoView({ block: 'nearest' })
    }
  }
  return { insert, menu }
}

export function replies(find: Find, api: Dashboard) {
  const open = find<HTMLButtonElement>('#replies')
  const dialog = find<HTMLDialogElement>('#reply-dialog')
  const enabledCount = find('#enabled-count')
  const list = find('#rule-list')
  const status = find('#rule-status')
  const add = find<HTMLButtonElement>('#rule-add')
  const apply = find<HTMLButtonElement>('#rule-apply')
  const cancel = find<HTMLButtonElement>('#rule-cancel')
  let state: ReplyState
  let online = false
  let session = 0
  let saved: ReplyRule[] | undefined
  let draft: ReplyRule[] = []
  let loading = false, saving = false
  let failedAt: number | undefined
  let success: number | undefined

  function clearFeedback() {
    window.clearTimeout(success)
    success = failedAt = undefined
  }

  function showCount() {
    enabledCount.textContent = saved ? '已啟用 ' + draft.filter(rule => rule.enabled !== false).length + ' / ' + draft.length : ''
  }

  function controls() {
    const busy = saving || state.pending
    const retry = failedAt !== undefined || !saved && !loading
    const error = state.error || (!online ? '監看頁連線中斷' : retry && !busy
      ? saved ? '套用失敗，請重試。' : '載入失敗，請重試。' : '')
    status.className = error ? 'bad' : success ? 'ok' : 'dim'
    status.textContent = error || (busy ? '套用中' : loading ? '載入中' : success ? '已生效' : '')
    list.inert = busy || !!state.error || !online && failedAt !== undefined
    add.disabled = !saved || list.inert
    cancel.disabled = busy
    apply.textContent = retry && !state.error ? '重試' : '套用'
    apply.disabled = !online || list.inert || loading || !!saved && sameRules(saved, draft)
  }

  function render(edit = -1, issues: ReplyIssue[] = []) {
    const rows = draft.map((rule, index) => {
      const row = el('div', '', 'rule')
      const commands = el('div', '', 'commands'), reply = el('div', '', 'reply')
      const editing = index === edit
      const actions = el('div', '', 'rule-tools')
      const toggle = el('button', editing ? '完成' : '編輯')
      const remove = el('button', '刪除', 'bad')
      toggle.onclick = () => {
        render(editing ? -1 : index)
        if (editing) list.children[index].scrollIntoView({ block: 'nearest' })
      }
      remove.onclick = () => {
        draft.splice(index, 1)
        clearFeedback()
        render()
      }
      actions.append(toggle, remove)

      function changed() {
        clearFeedback()
        list.querySelectorAll('.rule-error').forEach(node => node.remove())
        list.querySelectorAll('[aria-invalid]').forEach(node => node.removeAttribute('aria-invalid'))
        controls()
      }
      const label = el('label', '', 'choice enable')
      const enable = el('input')
      enable.type = 'checkbox'
      enable.checked = rule.enabled !== false
      enable.setAttribute('aria-label', '啟用 ' + (rule.command || '新指令'))
      enable.onchange = () => {
        rule.enabled = enable.checked
        showCount()
        changed()
      }
      label.title = '啟用此筆回覆'
      label.append(enable, icon('check'))

      for (const field of commandFields) {
        const optional = field === 'secondCommand'
        if (!editing && optional && !rule[field]) continue
        const cell = el('div', '', field)
        if (editing) {
          const input = el('input')
          input.placeholder = optional ? '指令二' : '指令一'
          input.autocomplete = 'off'
          input.required = !optional
          input.setAttribute('aria-label', input.placeholder)
          input.value = rule[field] ?? ''
          input.oninput = () => {
            if (optional && !input.value) delete rule.secondCommand
            else rule[field] = input.value && normalizeCommand(input.value)
            changed()
          }
          cell.append(input)
        } else cell.textContent = rule[field] ?? ''
        commands.append(cell)
      }
      if (editing) {
        row.classList.add('editing')
        const text = el('textarea')
        text.placeholder = '輸入文字或插入圖片'
        text.setAttribute('aria-label', '回覆內容')
        text.rows = 4
        text.value = rule.reply
        text.oninput = () => {
          rule.reply = text.value
          changed()
        }
        const { insert, menu } = imagePicker(api, text)
        reply.append(text, menu)
        actions.append(insert)
      } else {
        reply.textContent = rule.reply
        reply.title = rule.reply
      }
      row.append(label, commands, reply, actions)
      return row
    })
    for (const { index, field, message } of issues) {
      const cell = rows[index].querySelector('.' + field)!
      cell.querySelector('input,textarea')?.setAttribute('aria-invalid', 'true')
      cell.append(el('p', message, 'bad rule-error'))
    }
    list.replaceChildren(...rows)
    if (!rows.length && saved) list.append(el('p', '尚未設定自動回覆', 'empty'))
    showCount()
    controls()
    if (edit >= 0) {
      rows[edit].scrollIntoView({ block: 'nearest' })
      const row = rows[edit]
      const field = row.querySelector<HTMLElement>('[aria-invalid]') ?? row.querySelector<HTMLInputElement>('.command input')
      field?.focus()
    }
  }

  async function load() {
    const current = session
    loading = true
    controls()
    try {
      const rules = await api.replyRules()
      if (session !== current) return
      saved = rules
      draft = structuredClone(rules)
    } catch { /* 讀不到時保留重試入口，不以空白清單覆蓋。 */ }
    if (session !== current) return
    loading = false
    render()
  }

  function applied() {
    saved = structuredClone(draft)
    clearFeedback()
    success = window.setTimeout(() => { success = undefined; controls() }, 3000)
    render()
  }

  open.onclick = () => {
    ++session
    dialog.showModal()
    if (state.error) controls()
    else void load()
  }
  find('#reply-dialog .close').onclick = cancel.onclick = () => dialog.close()
  dialog.onclose = () => {
    ++session
    clearFeedback()
    saved = undefined
    loading = saving = false
    draft = []
    showCount()
    list.replaceChildren()
  }
  add.onclick = () => {
    clearFeedback()
    draft.push({ command: '', reply: '', enabled: false })
    render(draft.length - 1)
  }
  apply.onclick = async () => {
    if (apply.disabled) return
    if (!saved) return load()
    const current = session, revision = state.revision
    clearFeedback()
    const issues = validateRules(draft)
    if (issues.length) return render(issues[0].index, issues)
    saving = true
    controls()
    try {
      const errors = await api.applyReplies(draft)
      if (current !== session) return
      saving = false
      if (errors.length) render(errors[0].index, errors)
      else applied()
    } catch {
      if (current !== session) return
      saving = false
      failedAt = revision
      settle()
    }
  }

  // 回應遺失時，沿用重連取得的成功重載版本，不自動重送。
  function settle() {
    if (online && !state.pending && !state.error && failedAt !== undefined && state.revision !== failedAt) applied()
    else controls()
  }

  return {
    update(next: ReplyState, connected: boolean) {
      if (state && online === connected && state.revision === next.revision && state.pending === next.pending
        && state.error === next.error && state.count === next.count) return
      state = next
      online = connected
      open.disabled = !online || state.pending
      open.title = state.error
      open.classList.toggle('bad', !!state.error)
      find('#replies span').textContent = '自動回覆（' + state.count + '）'
      if (dialog.open) settle()
    },
    dispose() {
      ++session
      clearFeedback()
      dialog.close()
    }
  }
}
