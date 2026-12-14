import type { ReplyIssue, ReplyRule, ReplyState } from '../contracts.js'

export function isReplyRuleList(value: unknown): value is ReplyRule[] {
  return Array.isArray(value) && value.every(row =>
    typeof row?.command === 'string' && typeof row.reply === 'string' &&
    (row.secondCommand === undefined || typeof row.secondCommand === 'string') &&
    (row.enabled === undefined || typeof row.enabled === 'boolean'))
}

export function normalizeCommand(input: string): string {
  return input.startsWith('!') ? input : '!' + input
}

export function normalizeRule({ command, secondCommand, reply, enabled = true }: ReplyRule): ReplyRule {
  const rule: ReplyRule = { command: normalizeCommand(command), reply, enabled }
  if (secondCommand) rule.secondCommand = normalizeCommand(secondCommand)
  return rule
}

export function sameRules(saved: ReplyRule[], draft: ReplyRule[]) {
  return saved.length === draft.length && saved.every((rule, i) => {
    const next = normalizeRule(draft[i])
    return rule.command === next.command && rule.secondCommand === next.secondCommand &&
      rule.reply === next.reply && (rule.enabled !== false) === next.enabled
  })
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

export const commandFields = ['command', 'secondCommand'] as const

export function validateRules(rules: ReplyRule[], images?: string[]): ReplyIssue[] {
  const issues: ReplyIssue[] = []
  const files = images && new Set(images.map(name => name.toLowerCase()))
  const normalized = rules.map(normalizeRule)
  const counts = new Map<string, number>()
  for (const rule of normalized) {
    for (const field of commandFields) {
      const name = rule[field]
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  normalized.forEach((rule, index) => {
    for (const field of commandFields) {
      const name = rule[field]
      if (!name) continue
      if (name === '!' || /\s/u.test(name)) {
        issues.push({ index, field, message: '指令名稱不可為空或含空白。' })
      } else if (counts.get(name)! > 1) {
        issues.push({ index, field, message: '指令重複。' })
      }
    }
    const { reply } = rule
    try {
      if (!reply.trim()) throw new Error('回覆不可為空或只有空白。')
      const parts = splitReply(reply)
      if (files && rule.enabled) {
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

// 兩個指令共用同一筆規則，排隊前統一用第一個指令合併。
export class ReplyTable {
  private rules: ReplyRule[] = []
  private readonly byCommand = new Map<string, ReplyRule>()
  private revision = 0
  pending = false
  error = ''

  get state(): ReplyState {
    return { count: this.rules.length, revision: this.revision, pending: this.pending, error: this.error }
  }

  list() { return this.rules.slice() }
  resolve(command: string) { return this.byCommand.get(command)?.command }
  get(command: string) { return this.byCommand.get(command)?.reply }
  clear() {
    this.rules = []
    this.byCommand.clear()
  }

  replace(rules: ReplyRule[]) {
    this.clear()
    this.rules = rules
    for (const rule of rules) {
      if (rule.enabled === false) continue
      this.byCommand.set(rule.command, rule)
      if (rule.secondCommand) this.byCommand.set(rule.secondCommand, rule)
    }
    this.error = ''
    this.revision++
  }
}
