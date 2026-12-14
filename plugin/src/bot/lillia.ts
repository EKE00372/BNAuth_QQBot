import { h, type Bot, type Bots, type Context, type Session } from '@luckylillia-dev/plugin-sdk'
import { Status } from '@satorijs/protocol'
import type { Group, Host, Incoming, SendResult } from '../contracts.js'

// v9.0.13 的 BotsService 公開方法與事件尚未列入 SDK 1.2.0 的型別。
type GroupPlace = Pick<Session, 'platform' | 'selfId' | 'guildId' | 'channelId' | 'isDirect' | 'userId'>
type ScopedBots = Bots & {
  ownerOf?(ctx: Context): string | undefined
  allows?(ctx: Context, place: GroupPlace): boolean
}
declare module 'cordis' {
  interface Events {
    'plugins/changed'(id?: string): void
  }
}

function displayText(elements: Session['elements']): string {
  let text = ''
  for (const { type, attrs, children } of elements) {
    switch (type) {
      case 'text': text += attrs.content ?? ''; break
      case 'br': text += '\n'; break
      case 'img': text += '[圖片]'; break
      case 'file': text += '[檔案]'; break
      case 'audio': text += '[語音]'; break
      case 'at': text += '@' + (attrs.name || attrs.id || '全體成員'); break
      case 'face': text += '[' + (attrs.name || '表情') + ']'; break
      case 'quote': case 'message': break
      default: if (children.length) text += displayText(children)
    }
  }
  return text
}

function incoming(session: Session, group: string): Incoming {
  const { member, user } = session.event
  const nickname = member?.nick || user?.nick || user?.name || member?.user?.nick || member?.user?.name
  const text = displayText(session.elements)
  // Satori 解析元素時會剝除首尾換行。核對原始標記，以免顯示文字恰好等於指令。
  const plain = !session.event.message?.quote && session.elements.length > 0
    && session.elements.every(part => part.type === 'text') && h.escape(text) === session.content
  return {
    account: session.selfId, group, id: session.messageId,
    nickname: nickname || session.userId || '未知',
    text, plain, sender: session.userId, time: session.timestamp,
    self: session.userId === session.selfId,
  }
}

export function createHost(ctx: Context): Host {
  const bots: ScopedBots = ctx.bots
  let current: Bot | undefined
  let account = ''
  let online = false

  function allowed(group: string, userId?: string) {
    return bots.allows?.(ctx, {
      platform: 'ntqq', selfId: account, guildId: group, channelId: group, isDirect: false, userId,
    }) ?? true
  }

  return {
    subscribe(receiver) {
      let closed = false
      function status(initial = false) {
        if (closed) return
        // 登出時舊物件的狀態可能仍在線。只採用目前註冊的 NTQQ。
        const available = [...bots].reverse().filter(bot => bot.platform === 'ntqq')
        const bot = available.find(bot => bot.status === Status.ONLINE) ?? available[0]
        const connected = bot?.status === Status.ONLINE
        if (!initial && current === bot && connected === online && (!bot || bot.selfId === account)) return
        current = bot
        account = bot?.selfId || account
        online = connected
        receiver.connection({ account, online })
      }

      const offStatus = ctx.on('bot/status', bot => {
        if (bot.platform === 'ntqq') status()
      })
      const offSession = ctx.on('bot/session', session => {
        if (closed || !online || session.bot !== current || session.selfId !== account || session.isDirect) return
        switch (session.type) {
          case 'message-created': {
            // 讀取 elements 會觸發宿主解析訊息，先排除未監看的群。
            const group = session.guildId ?? session.channelId
            if (group && /^\d+$/.test(group) && receiver.watches(group)) receiver.message(incoming(session, group))
            break
          }
          case 'guild-member-added': case 'guild-member-removed':
          case 'guild-added': case 'guild-removed': {
            if (session.type.startsWith('guild-member-') && session.userId !== account) break
            const group = session.guildId ?? session.channelId
            receiver.refresh(group ? { group, joined: session.type.endsWith('-added') } : undefined)
            break
          }
          case 'guild-updated':
            receiver.refresh()
        }
      })
      const offScope = ctx.on('plugins/changed', id => {
        if (!closed && id && id === bots.ownerOf?.(ctx)) receiver.scope()
      })
      status(true)
      return () => {
        if (closed) return
        closed = true
        offScope()
        offSession()
        offStatus()
        current = undefined
        account = ''
        online = false
      }
    },

    async groups(requested, signal) {
      signal.throwIfAborted()
      const bot = current
      if (!bot?.getGuildList || !online || requested !== account) throw new Error('無法取得群列表')
      const rows = new Map<string, Group>()
      const cursors = new Set<string>()
      let next: string | undefined
      do {
        const page = await bot.getGuildList(next)
        signal.throwIfAborted()
        if (bot !== current || !online || requested !== account) throw new Error('QQ 連線已變更')
        for (const { id, name, avatar } of page.data) {
          if (typeof id !== 'string' || !/^\d+$/.test(id)) throw new Error('群號格式錯誤')
          const row: Group = { id }
          if (typeof name === 'string' && name) row.name = name
          if (typeof avatar === 'string' && avatar) row.avatar = avatar
          rows.set(id, row)
        }
        next = page.next
        if (next) {
          if (cursors.has(next)) throw new Error('群列表分頁重複')
          cursors.add(next)
        }
      } while (next)
      return [...rows.values()]
    },

    allowed,

    async send(requested, group, lines): Promise<SendResult> {
      const bot = current
      if (!bot || !online || requested !== account || bot.selfId !== requested
        || bot.status !== Status.ONLINE || bots.get(bot.sid) !== bot
        || !/^\d+$/.test(group) || !allowed(group)) return 'failed'

      // 背景發送不經過事件範圍過濾。排隊期間可能改過成員限制。
      const content: h[] = []
      for (const { parts, people } of lines) {
        const targets = people.filter(id => allowed(group, id))
        if (!targets.length) continue
        if (content.length) content.push(h.text('\n'))
        for (const part of parts) {
          if (typeof part === 'string') content.push(h.text(part))
          else {
            // SDK 編碼 Uint8Array 時會取整個底層陣列。用 Buffer 限定本張圖片的位元組範圍。
            const { bytes, mime } = part
            content.push(h.image(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), mime))
          }
        }
        for (const id of targets) content.push(h.text(' '), h('at', { id }))
      }
      if (!content.length) return 'failed'
      try {
        const result = await bot.sendMessage(group, content)
        return Array.isArray(result) && result.some(message => message?.id) ? 'accepted' : 'unknown'
      } catch (error) {
        // NTQQ 可能已送出但未等到自己的群訊息回傳。
        if (!(error instanceof Error) || /timeout|timed out|超时|逾時|ECONNRESET|aborted/i.test(error.name + ' ' + error.message)) return 'unknown'
        return 'failed'
      }
    },
  }
}
