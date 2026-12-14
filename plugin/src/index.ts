import type { Context } from '@luckylillia-dev/plugin-sdk'
import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Coordinator } from './coordinator.js'
import { createHost } from './bot/lillia.js'
import { ConfigStore, ReplyStore, readUtf8, readPoems } from './bot/files.js'
import { Journal } from './bot/logs.js'
import { lock } from './bot/lock.js'
import { Page, prefix } from './bot/page.js'

declare const __VERSION__: string
export const name = 'bnauth-qqbot'
export const inject = ['bots', 'webuiServer']

export async function apply(ctx: Context) {
  const root = dirname(dirname(dirname(realpathSync(fileURLToPath(import.meta.url)))))
  const unlock = await lock(root)
  let app: Coordinator | undefined, page: Page | undefined
  let closed = false
  const stop = async () => {
    if (closed) return
    closed = true
    page?.dispose()
    try { await app?.stop() } finally { await unlock() }
  }
  try {
    ctx.effect(() => stop)
    const tablePath = join(root, 'alias.json')
    const services = {
      version: __VERSION__, config: new ConfigStore(root), replies: new ReplyStore(root), journal: new Journal(root),
      tablePath, readTable: () => readUtf8(tablePath), poems: await readPoems(root)
    }
    if (closed) return
    app = new Coordinator(createHost(ctx), services)
    await app.start()
    if (closed) return
    page = new Page(app, services)
    ctx.webuiServer.route(prefix, page)
  } catch (error) {
    await stop()
    throw error
  }
}
