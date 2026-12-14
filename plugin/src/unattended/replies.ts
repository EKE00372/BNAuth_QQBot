import type { ReplyIssue, ReplyRule, ReplyState } from '../contracts.js'

export function isReplyRuleList(value: unknown): value is ReplyRule[] {
  return Array.isArray(value) && value.every(row =>
    typeof row?.command === 'string' && typeof row.reply === 'string')
}

export function normalizeCommand(input: string): string {
  return input.startsWith('!') ? input : '!' + input
}

export function sameRules(saved: ReplyRule[], draft: ReplyRule[]) {
  return saved.length === draft.length && saved.every(({ command, reply }, i) =>
    command === normalizeCommand(draft[i].command) && reply === draft[i].reply)
}

export function imageMime(name: string): string | undefined {
  // 標記以 ] 結束，只接受檔名，禁止路徑、磁碟機代號及 NTFS 替代資料流。
  const ext = /^[^<>:"/\\|?*\x00-\x1f\]]+\.(png|jpe?g|gif)$/i.exec(name)?.[1].toLowerCase()
  if (ext) return ext === 'jpg' ? 'image/jpeg' : 'image/' + ext
}

export function splitReply(reply: string) {
  const parts: (string | { name: string; mime: string })[] = []
  const pieces = reply.split(/\[圖片:([^\]]*)\]/u)
  for (const [index, piece] of pieces.entries()) {
    if (index % 2 === 0) {
      if (piece.includes('[圖片:')) throw new Error('圖片標記格式錯誤。')
      if (piece) parts.push(piece)
    } else {
      const mime = imageMime(piece)
      if (!mime) throw new Error('圖片檔名或格式不符。')
      parts.push({ name: piece, mime })
    }
  }
  return parts
}

export function validateRules(rules: ReplyRule[], images?: string[]): ReplyIssue[] {
  const issues: ReplyIssue[] = []
  const files = images && new Set(images.map(name => name.toLowerCase()))
  const names = rules.map(rule => normalizeCommand(rule.command))
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  rules.forEach(({ reply }, index) => {
    const name = names[index]
    if (name === '!' || /\s/u.test(name)) {
      issues.push({ index, field: 'command', message: '指令名稱不可為空或含空白。' })
    } else if (counts.get(name)! > 1) {
      issues.push({ index, field: 'command', message: '指令重複。' })
    }
    try {
      if (!reply.trim()) throw new Error('回覆不可為空或只有空白。')
      const parts = splitReply(reply)
      if (files) {
        for (const part of parts) {
          if (typeof part !== 'string' && !files.has(part.name.toLowerCase())) {
            issues.push({ index, field: 'reply', message: '找不到圖片「' + part.name + '」。' })
          }
        }
      }
    } catch (error) {
      issues.push({ index, field: 'reply', message: (error as Error).message })
    }
  })
  return issues
}

// 收訊只查索引。完整內容僅在開啟編輯視窗時交給後台。
export class ReplyTable {
  private readonly rules = new Map<string, ReplyRule>()
  private revision = 0
  pending = false
  error = ''

  get state(): ReplyState {
    return { count: this.rules.size, revision: this.revision, pending: this.pending, error: this.error }
  }

  list() { return [...this.rules.values()] }
  has(command: string) { return this.rules.has(command) }
  get(command: string) { return this.rules.get(command)?.reply }
  clear() { this.rules.clear() }

  replace(rules: ReplyRule[]) {
    this.clear()
    for (const rule of rules) this.rules.set(rule.command, rule)
    this.error = ''
    this.revision++
  }
}
