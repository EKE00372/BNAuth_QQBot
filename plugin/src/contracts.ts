export const botTitle = 'BNAuth QQBot'
export const compareIds = new Intl.Collator('en', { numeric: true }).compare
export const chatLimit = 20

export interface GroupSelection { replies: string[]; codes: string[] }

export function selectedIds({ replies, codes }: GroupSelection) {
  return [...new Set([...replies, ...codes])].sort(compareIds)
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i])

export function sameSelection(a: GroupSelection, b: GroupSelection) {
  return sameIds(a.replies, b.replies) && sameIds(a.codes, b.codes)
}

export interface Group { id: string; name?: string; avatar?: string }
export interface GroupRow extends Group { restricted: boolean; absent: boolean }
export interface Chat { time: number; nickname: string; text: string; seq: number }
export interface Incoming {
  account: string; group: string; id?: string; nickname: string; text: string
  time: number; self: boolean; sender?: string; plain: boolean
}
export type Prefix = '-' | '!'
export type ReplyPart = string | { bytes: Uint8Array; mime: string }
export interface ReplyLine { parts: ReplyPart[]; people: string[] }
export interface ReplyRule { command: string; secondCommand?: string; reply: string; enabled?: boolean }
export interface ReplyIssue { index: number; field: keyof ReplyRule; message: string }
export interface ReplyState { count: number; error: string; pending: boolean; revision: number }
export type SendResult = 'accepted' | 'failed' | 'unknown'
export interface Connection { account: string; online: boolean }
export interface Membership { group: string; joined: boolean }
export interface Receiver {
  connection(value: Connection): void
  watches(group: string): boolean
  message(value: Incoming): void
  refresh(change?: Membership): void
  scope(): void
}
export interface Host {
  subscribe(receiver: Receiver): () => void
  groups(account: string, signal: AbortSignal): Promise<Group[]>
  allowed(group: string, userId?: string): boolean
  send(account: string, group: string, lines: ReplyLine[]): Promise<SendResult>
}
export interface LogEntry {
  time: number; source: string; stage: string; result: string
  group?: string; received?: number; count?: number; detail?: string
}
export type LogMeta = Pick<LogEntry, 'group'|'count'|'received'> & { prefix?: Prefix }
export interface LogQuery { group?: string; from?: number; to?: number; search?: string; full?: boolean }
export interface TableState {
  path: string; status: 'loading'|'ready'|'error'
  last?: { count: number; time: number }; errors: string[]
}
export interface Snapshot {
  version: string; updated: number
  qq: 'offline'|'online'|'disconnected'
  loading: 'idle'|'loading'|'error'
  groups: GroupRow[]; saved: GroupSelection; active: GroupSelection; watching: string[]
  configError: string; pending: boolean; failed?: GroupSelection
  chats: Record<string, Chat[]>; table: TableState; replies: ReplyState
  logError: boolean; unsaved: LogEntry[]; logRevision: number
}
export type Notice =
  | {type:'state'; state: Snapshot}
  | {type:'live'; group: string; chat: Chat; cached: boolean; updated: number}
  | {type:'disconnected'|'occupied'}
export interface Dashboard {
  subscribe(fn: (event: Notice) => void): () => void
  apply(selection: GroupSelection): Promise<void>
  replyRules(): Promise<ReplyRule[]>
  images(): Promise<string[]>
  applyReplies(rules: ReplyRule[]): Promise<ReplyIssue[]>
  refresh(): Promise<void>
  reload(): Promise<void>
  logs(query: LogQuery): Promise<LogEntry[]>
  logGroups(): Promise<string[]>
}
