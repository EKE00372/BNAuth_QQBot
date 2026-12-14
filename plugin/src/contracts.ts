export const botTitle = 'BNAuth_QQBot'
export const compareIds = new Intl.Collator('en', { numeric: true }).compare
export const chatLimit = 20

export interface Group { id: string; name?: string; avatar?: string }
export interface GroupRow extends Group { restricted: boolean; absent: boolean }
export interface Chat { time: number; nickname: string; text: string; seq: number }
export interface Incoming {
  account: string; group: string; id?: string; nickname: string; text: string
  time: number; self: boolean; sender?: string; plain: boolean
}
export interface ReplyLine { text: string; people: string[] }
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
  allowed(group: string): boolean
  send(account: string, group: string, lines: ReplyLine[]): Promise<SendResult>
}
export interface LogEntry {
  time: number; source: string; stage: string; result: string
  group?: string; received?: number; count?: number; detail?: string
}
export interface LogQuery { group?: string; from?: number; to?: number; search?: string; full?: boolean }
export interface TableState {
  path: string; status: 'loading'|'ready'|'error'
  last?: { count: number; time: number }; errors: string[]
}
export interface Snapshot {
  version: string; updated: number
  qq: 'offline'|'online'|'disconnected'
  loading: 'idle'|'loading'|'error'
  groups: GroupRow[]; saved: string[]; active: string[]; watching: string[]
  configError: string; pending: boolean; failed?: string[]
  chats: Record<string, Chat[]>; table: TableState
  logError: boolean; unsaved: LogEntry[]; logRevision: number
}
export type Notice =
  | {type:'state'; state: Snapshot}
  | {type:'live'; group: string; chat: Chat; cached: boolean; updated: number}
  | {type:'disconnected'|'occupied'}
export interface Dashboard {
  subscribe(fn: (event: Notice) => void): () => void
  apply(ids: string[]): Promise<void>
  refresh(): Promise<void>
  reload(): Promise<void>
  logs(query: LogQuery): Promise<LogEntry[]>
  logGroups(): Promise<string[]>
}
