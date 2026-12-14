import { createServer } from 'node:net'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { botTitle } from '../contracts.js'

// Windows 以具名管道獨占同一實體目錄。程序退出即釋放，不留下鎖檔。
export async function lock(root: string): Promise<() => Promise<void>> {
  const id = createHash('sha256').update(root.toLowerCase()).digest('hex')
  const path = process.platform === 'win32' ? '\\\\.\\pipe\\bnauth-qqbot-' + id : join(tmpdir(), id + '.sock')
  const server = createServer(socket => socket.destroy())
  await new Promise<void>((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) => reject(error.code === 'EADDRINUSE'
      ? new Error(botTitle + ' 已在其他實例運行。') : error))
    server.listen({ path, exclusive: true }, () => resolve())
  })
  return () => new Promise(resolve => server.close(() => resolve()))
}
