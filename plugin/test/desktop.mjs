// 僅由 package:test 打入測試版，直接取代真實 QQ 接入，不連線或送訊。
import { mkdirSync, readFileSync, realpathSync, renameSync, watch, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const number = value => typeof value === 'string' && /^\d+$/.test(value)
export function createHost(_ctx, root = resolve(realpathSync(import.meta.dirname), '../..')) {
  const inbox = join(root, '.QQBOT_SIMULATION')
  let groups = [
    { id: '100000', name: '乙' }, { id: '99999', name: '甲' }, { id: '200000', name: '丙' },
  ]
  let account = '10001', online = true, fail = false
  let echo
  let restricted = new Set()
  return {
    async groups(id, signal) {
      signal.throwIfAborted()
      if (fail || !online || id !== account) {
        fail = false
        throw new Error('載入失敗')
      }
      return groups
    },
    allowed: id => !restricted.has(id),
    async send(requested, group, lines) {
      if (!echo || !online || account !== requested || restricted.has(group)) return 'failed'
      // 模擬宿主回傳自己的發言，和其他群訊息一起暫存。
      const text = lines.map(({ parts, people }) =>
        parts.map(part => typeof part === 'string' ? part : '[圖片]').join('') + people.map(id => ' @' + id).join('')
      ).join('\n')
      echo({ account, group, id: randomUUID(), nickname: 'BNAuth QQBot（模擬）', sender: account,
        text, time: Date.now(), self: true, plain: false })
      return 'accepted'
    },
    subscribe(receiver) {
      echo = value => receiver.message(value)
      function command([op, ...args]) {
        const [first, text, nickname = '模擬成員', id = randomUUID(), sender = '10002'] = args
        switch (op) {
          case 'online':
            if (first !== undefined && !number(first)) break
            account = first ?? account
            online = true
            return receiver.connection({ account, online })
          case 'offline':
            online = false
            return receiver.connection({ account, online })
          case 'groups':
            if (!args.every(s => /^\d+(:.*)?$/.test(s))) break
            groups = args.map(s => {
              const [id, ...parts] = s.split(':')
              return { id, name: parts.join(':') }
            })
            return receiver.refresh()
          case 'restrict':
            if (!args.every(number)) break
            restricted = new Set(args)
            return receiver.scope()
          case 'fail': case 'recover':
            // 只讓下一次讀取失敗，方便直接點後台的提示重試。
            fail = op === 'fail'
            return receiver.refresh()
          case 'message':
            if (!number(first) || typeof text !== 'string' || !number(sender)) break
            if (!online) throw new Error('請先模擬上線。')
            return receiver.message({
              account, group: first, id: id === '-' ? '' : id, nickname, text, sender,
              time: Date.now(), self: account === sender, plain: true,
            })
        }
        throw new Error('請檢查模擬命令及參數。')
      }

      mkdirSync(inbox, { recursive: true })
      // CLI 先寫暫存檔再改名。取件時再改名，避免重複處理同一個檔案事件。
      const watcher = watch(inbox, { persistent: false }, (_, file) => {
        if (!file || !/^[0-9a-f-]{36}\.json$/.test(file)) return
        const request = join(inbox, file)
        try { renameSync(request, request + '.pending') } catch { return }
        let result = 'ok'
        try {
          command(JSON.parse(readFileSync(request + '.pending', 'utf8')))
        } catch {
          result = '模擬命令失敗，請確認連線狀態與參數。'
        }
        try {
          writeFileSync(request + '.tmp', result)
          renameSync(request + '.tmp', request + '.done')
        } catch { /* CLI 會提示收不到回覆 */ }
      })
      watcher.on('error', () => watcher.close())
      receiver.connection({ account, online })
      return () => { echo = undefined; watcher.close() }
    },
  }
}
