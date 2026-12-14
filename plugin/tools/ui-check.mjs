// 額外的離線畫面驗收。開發機須有 Playwright 與 Chrome，執行 node tools/ui-check.mjs。
// PLAYWRIGHT 可指定已安裝的套件路徑，UI_SHOTS 可指定既有的截圖目錄。
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { build } from 'esbuild'

const playwright = process.env.PLAYWRIGHT || 'playwright'
const require = createRequire(import.meta.url)
const { chromium } = require(require.resolve(playwright, { paths: [import.meta.dirname, process.execPath] }))
const shots = process.env.UI_SHOTS || process.argv[2]
const bundle = await build({
  stdin: { contents: "export { mount } from './mount.ts'; export { connect } from './connect.ts'", resolveDir: join(process.cwd(), 'src/webui') },
  bundle: true, write: false,
  format: 'iife', globalName: 'qqbot', loader: { '.css': 'text' },
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 688 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' })
  const page = await context.newPage()
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => route.abort())
  await page.setContent('<!doctype html><body style="margin:0"><div id="root"></div></body>')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const mount = () => page.evaluate(version => {
    const now = Date.parse('2026-12-14T18:33:23+08:00')
    const groups = ['100000', '99999', '200000', '310002', '450000'].map((id, i) => ({
      id, name: ['晚風遠征隊', '星霜公會', '週末開荒團', '湖畔釣魚社', ''][i],
      restricted: i === 3, absent: i === 4,
    }))
    const messages = Array.from({ length: 20 }, (_, seq) => ({
      seq, time: now - 10000 * (20 - seq), nickname: ['小明', '小華', '小鹿'][seq % 3],
      text: (seq + 1) + ' ' + ['這週的時間表 [圖片]', '在這裡集合 👋', '週末見！'][seq % 3],
    }))
    const logs = Array.from({ length: 22 }, (_, i) => ({
      group: i < 10 ? '99999' : '100000', time: now - 10000 * i, source: '群組',
      stage: '接收', result: i === 5 ? '發送失敗' : '外掛已收到',
    }))
    const initial = { replies: ['99999','100000'], codes: ['99999'] }
    window.watching = selection => [...new Set([...selection.replies, ...selection.codes])]
    let notify
    const state = {
      version, updated: now, qq: 'online', loading: 'idle', groups,
      saved: initial, active: initial, watching: ['100000', '99999'],
      configError: '', pending: false, chats: { 99999: messages, 100000: [] },
      replies: { count: 0, pending: false, error: '', revision: 1 },
      table: { status: 'ready', path: 'D:\\Bot\\BNAuth_QQBot\\alias.json', last: { count: 15, time: now }, errors: [] },
      logError: false, unsaved: [], logRevision: 0,
    }
    window.session = state
    window.rules = []
    window.ruleWrites = 0
    window.send = patch => { Object.assign(state, patch); notify({ type: 'state', state: structuredClone(state) }) }
    const api = {
      subscribe(fn) {
        notify = fn
        window.notice = fn
        window.send({})
        return () => { window.released = true }
      },
      apply(selection) {
        window.send({ pending: true, failed: undefined })
        return new Promise(resolve => {
          window.finish = ok => {
            window.send(ok ? { saved: selection, active: selection, watching: watching(selection) } : { failed: selection })
            window.send({ pending: false })
            resolve()
          }
        })
      },
      async refresh() { window.send({ loading: 'idle' }) },
      async replyRules() { return structuredClone(rules) },
      async images() { return ['集合.gif', '據點.png'] },
      async applyReplies(draft) {
        const index = draft.findIndex(rule => rule.enabled !== false && rule.reply.includes('[圖片:缺圖.jpg]'))
        if (index >= 0) return [{ index, field: 'reply', message: '找不到圖片「缺圖.jpg」。' }]
        window.ruleWrites++
        window.send({ replies: { ...state.replies, pending: true } })
        if (window.failRules) {
          window.send({ replies: { ...state.replies, pending: false } })
          throw Error()
        }
        window.rules = structuredClone(draft)
        if (window.loseResponse) window.notice({ type: 'disconnected' })
        window.send({ replies: { pending: false, count: rules.length, error: '', revision: state.replies.revision + 1 } })
        if (window.loseResponse) throw Error()
        return []
      },
      async reload() {
        window.send({ table: { ...state.table, status: 'error', errors: ['第 3 筆名稱為空。', '修復後請按「重新載入」。'] } })
      },
      async logGroups() { ++window.groupReads; return ['99999', '100000'] },
      async logs(query) {
        window.logReads.push(query)
        if (query.full && window.slowSearch) await window.slowSearch.promise
        if (window.readFailure) throw new Error()
        const rows = logs.filter(row => (!query.group || row.group === query.group)
          && (!query.from || row.time >= query.from && row.time <= query.to)
          && (!query.search || (row.result + row.group).includes(query.search)))
        return query.full ? rows : rows.slice(0, 10)
      },
    }
    window.groupReads = 0
    window.logReads = []
    window.openDashboard = () => { window.unmount = qqbot.mount(document.querySelector('#root'), api) }
    window.openDashboard()
  }, require('../package.json').version)
  await mount()
  const $ = selector => page.locator(selector)
  const unmount = () => page.evaluate(() => window.unmount())
  const snap = async name => {
    if (shots) await page.screenshot({ path: join(shots, name + '.png'), fullPage: true })
  }
  await snap('dashboard')
  // 回覆編輯器共用一份草稿，套用時才一次提交。模擬缺圖、寫檔失敗及遺失回應。
  const command = $('.command input'), secondCommand = $('.secondCommand input'), content = $('.rule textarea')
  const applyRules = $('#rule-apply')
  await $('#replies').click()
  assert.equal(await applyRules.isDisabled(), true)
  await $('#rule-add').click()
  const enabled = $('.rule .enable input')
  assert.equal(await enabled.isChecked(), false)
  assert.equal(await command.getAttribute('placeholder'), '指令一')
  assert.equal(await secondCommand.getAttribute('placeholder'), '指令二')
  assert.equal(await $('#enabled-count').textContent(), '已啟用 0 / 1')
  // 長回覆展開時只捲動列表，完成後收回兩行預覽。
  const shortHeight = (await content.boundingBox()).height
  const longText = Array.from({ length: 30 }, (_, i) => '第 ' + (i + 1) + ' 行').join('\n')
  await content.fill(longText)
  assert.ok(await content.evaluate(node => node.scrollHeight === node.clientHeight))
  assert.ok(await $('#rule-list').evaluate(node => node.scrollHeight > node.clientHeight))
  await $('.rule-tools button').first().click()
  assert.ok(await $('.rule .reply').evaluate(node => node.clientHeight <= parseFloat(getComputedStyle(node).lineHeight) * 2 + 1))
  await $('.rule-tools button').first().click()
  assert.equal(await content.inputValue(), longText)
  await command.fill('測試')
  await secondCommand.fill('测试')
  await content.fill('https://xxxx.com 12.2PTR測試指南')
  assert.equal((await content.boundingBox()).height, shortHeight)
  await $('.rule-tools button').first().click()
  assert.deepEqual(await $('.commands>div').allTextContents(), ['!測試', '!测试'])
  await $('#rule-add').click()
  await enabled.last().check()
  assert.equal(await $('#enabled-count').textContent(), '已啟用 1 / 2')
  await command.fill('!测试')
  await content.fill('   ')
  await applyRules.click()
  assert.equal(await $('.rule-error').count(), 3)
  assert.equal(await secondCommand.getAttribute('aria-invalid'), 'true')
  assert.equal(await command.getAttribute('aria-invalid'), null)
  await $('.rule-tools').last().locator('button').first().click()
  await command.fill('集合')
  await content.fill('[圖片:缺圖.jpg]')
  await applyRules.click()
  assert.match(await $('.rule-error').textContent(), /缺圖.jpg/)
  assert.equal(await content.getAttribute('aria-invalid'), 'true')
  assert.equal(await page.evaluate(() => ruleWrites), 0)
  await content.fill('  集合 👋\n[圖片:據點.png]  ')
  await content.evaluate(node => node.setSelectionRange(4, 4))
  await $('.insert').click()
  await $('.image-options button').first().click()
  const draftText = '  集合[圖片:集合.gif] 👋\n[圖片:據點.png]  '
  assert.equal(await content.inputValue(), draftText)
  await snap('replies')
  await page.evaluate(() => { window.failRules = true })
  await applyRules.click()
  assert.equal(await applyRules.textContent(), '重試')
  assert.equal(await content.inputValue(), draftText)
  assert.equal(await $('#replies').textContent(), '自動回覆（0）')
  await page.evaluate(() => { window.failRules = false })
  await applyRules.click()
  assert.equal(await $('#rule-status').textContent(), '已生效')
  assert.equal(await applyRules.isDisabled(), true)
  assert.equal(await $('#replies').textContent(), '自動回覆（2）')
  assert.equal(await $('.rule').last().locator('.commands').textContent(), '!集合')
  await $('.rule-tools button').first().click()
  assert.equal(await secondCommand.inputValue(), '!测试')
  await enabled.first().check()
  assert.equal(await applyRules.isEnabled(), true)
  await secondCommand.clear()
  await content.fill('放棄草稿')
  await $('.rule-tools button').last().click()
  await $('#rule-cancel').click()
  await $('#replies').click()
  assert.equal(await $('.rule').count(), 2)
  assert.equal(await enabled.first().isChecked(), false)
  assert.equal(await enabled.last().isChecked(), true)
  await enabled.first().check()
  await applyRules.click()
  assert.equal(await $('#enabled-count').textContent(), '已啟用 2 / 2')
  assert.equal(await page.evaluate(() => rules[0].enabled), true)
  assert.equal(await $('.rule .secondCommand').textContent(), '!测试')
  assert.deepEqual(await $('.rule .reply').allTextContents(), ['https://xxxx.com 12.2PTR測試指南', draftText])
  await $('.rule-tools button').last().click()
  await $('.rule-tools button').first().click()
  await secondCommand.clear()
  await page.evaluate(() => { window.loseResponse = true })
  await applyRules.click()
  assert.equal(await $('#rule-status').textContent(), '已生效')
  assert.equal(await applyRules.isDisabled(), true)
  assert.equal(await page.evaluate(() => ruleWrites), 4)
  assert.equal(await page.evaluate(() => 'secondCommand' in rules[0]), false)
  await page.keyboard.press('Escape')
  await page.evaluate(() => send({ replies: { ...session.replies, error:'修復 replies.json 後請重載外掛。' } }))
  await $('#replies').click()
  assert.match(await $('#rule-status').textContent(), /修復/)
  assert.equal(await $('#rule-add').isDisabled(), true)
  assert.equal(await applyRules.isDisabled(), true)
  await $('#reply-dialog .close').click()
  await page.evaluate(() => send({ replies: { ...session.replies, error:'' } }))
  assert.equal(await $('#apply').isDisabled(), true)
  const repliesBox = $('.group input[name=replies]'), codesBox = $('.group input[name=codes]')
  await $('.group .identity').first().click()
  assert.equal(await $('#apply').isDisabled(), true)
  await repliesBox.nth(1).uncheck()
  await codesBox.nth(1).check()
  assert.equal(await $('#amount').textContent(), '已選 2 / 5')
  assert.equal(await $('#apply').isEnabled(), true)
  await $('#cancel').click()
  assert.equal(await codesBox.nth(1).isChecked(), false)
  assert.equal(await repliesBox.nth(1).isChecked(), true)
  assert.equal(await $('#apply').isDisabled(), true)
  assert.equal(await $('#group').inputValue(), '99999')
  assert.equal(await $('.stamp time').first().textContent(), '18:33:23')
  assert.equal(await $('h1').textContent(), 'BNAuth QQBot')
  assert.equal(await $('.line').count(), 20)
  assert.deepEqual(await $('.group small').allTextContents(), ['99999','100000','200000','310002','450000'])
  assert.equal(await $('.entry').count(), 10)
  await $('.messages').evaluate(node => { node.scrollTop = 10 })
  await codesBox.first().uncheck()
  await $('#apply').click()
  await page.evaluate(() => finish(true))
  assert.deepEqual(await page.evaluate(() => session.active), { replies: ['99999','100000'], codes: [] })
  assert.equal(await $('.messages').evaluate(node => node.scrollTop), 10)
  await codesBox.first().check()
  await $('#apply').click()
  await page.evaluate(() => finish(true))
  await $('.search input').fill('開荒')
  await $('.group:visible input[name=codes]').check()
  assert.equal(await $('#amount').textContent(), '已選 3 / 5')
  await $('.search input').clear()
  await page.evaluate(() => send({ loading: 'error' }))
  await $('#retry-list').click()
  assert.equal(await $('#amount').textContent(), '已選 3 / 5')
  await $('#apply').click()
  assert.equal(await $('#feedback').textContent(), '套用中')
  await $('#cancel').click()
  await repliesBox.first().click()
  assert.equal(await $('#apply').isDisabled(), true)
  await page.evaluate(() => finish(false))
  assert.equal(await $('#apply').textContent(), '套用')
  assert.equal(await $('.group input').first().isChecked(), false)
  await repliesBox.first().click()
  assert.equal(await $('#apply').textContent(), '重試')
  await $('#apply').click()
  await page.evaluate(() => finish(true))
  assert.equal(await $('#feedback').textContent(), '已生效')
  assert.equal(await $('#apply').isDisabled(), true)
  await codesBox.nth(2).click()
  await page.evaluate(() => {
    // 套用回覆遺失，重新連線時服務端仍在處理。只看狀態確認結果。
    window.notice({ type: 'disconnected' })
    send({})
  })
  await $('#apply').click()
  await page.evaluate(() => {
    notice({ type: 'disconnected' })
    send({ pending: true })
    const selection = { replies: ['99999','100000'], codes: ['99999'] }
    send({ pending: false, saved: selection, active: selection, watching: watching(selection) })
  })
  assert.equal(await $('#apply').isDisabled(), true)
  assert.equal(await $('#feedback').textContent(), '已生效')
  await $('#reload').click()
  assert.match(await $('#state').textContent(), /已停用/)
  assert.equal(await $('.messages').evaluate(node => node.scrollTop), 10)
  await page.evaluate(() => {
    window.live = (group, text, cached) => notice({ type: 'live', group, cached, updated: session.updated + 1000,
      chat: { ...session.chats['99999'][0], text } })
    live('100000', '乙群新訊息', true)
    live('99999', '甲群新訊息', true)
    for (let i = 0; i < 2; i++) live('99999', '<img src=x>', false)
  })
  assert.equal(await $('.line').count(), 22)
  assert.equal(await $('.line img').count(), 0)
  await $('#group').selectOption('100000')
  assert.equal(await $('.line p').textContent(), '乙群新訊息')
  await $('#group').selectOption('99999')
  assert.equal(await $('.line').count(), 20)
  assert.equal(await $('.line p').last().textContent(), '甲群新訊息')
  assert.equal(await $('.stamp time').first().textContent(), '18:33:24')
  await $('.activity .date').fill('2026-12-12')
  assert.equal(await $('.events').textContent(), '查無處理紀錄')
  await $('.activity .reset').click()
  await $('.activity .scope').selectOption('100000')
  assert.equal(await $('.entry').count(), 10)
  await $('#all').click()
  assert.equal(await $('tbody tr').count(), 12)
  const updateLogs = async () => {
    await page.evaluate(() => {
      window.logReads = []
      window.groupReads = 0
      send({ logRevision: session.logRevision + 1 })
      send({ logRevision: session.logRevision + 1 })
    })
    await page.waitForFunction(() => logReads.length)
  }
  await updateLogs()
  assert.deepEqual(await page.evaluate(() => [groupReads, ...logReads.map(q => q.full)]), [0, true])
  assert.equal(await $('.entry').count(), 10)
  assert.equal(await $('tbody tr').count(), 12)
  await $('#search').fill('發送失敗')
  await $('#none').waitFor()
  await updateLogs()
  assert.deepEqual(await page.evaluate(() => logReads.map(q => q.search)), [undefined, '發送失敗'])
  assert.equal(await $('.entry').count(), 10)
  assert.equal(await $('tbody tr').count(), 0)
  // 慢查詢期間連續改條件，僅補查最後一次。關閉視窗則不補查。
  const delaySearch = async text => {
    await page.evaluate(() => {
      window.logReads = []
      window.slowSearch = Promise.withResolvers()
    })
    await $('#search').fill(text)
    await page.waitForFunction(() => logReads.length)
  }
  const releaseSearch = () => page.evaluate(() => {
    slowSearch.resolve()
    window.slowSearch = undefined
  })
  await delaySearch('查無結果')
  await $('dialog .scope').selectOption('99999')
  await $('#search').fill('100000')
  await $('dialog .scope').selectOption('100000')
  await releaseSearch()
  await $('tbody tr').first().waitFor()
  assert.deepEqual(await page.evaluate(() => logReads.map(q => q.search)), ['查無結果', '100000'])
  assert.equal(await $('tbody tr').count(), 12)

  await delaySearch('外掛已收到')
  await $('dialog .scope').selectOption('99999')
  await $('#close').click()
  // 瀏覽器在 close 事件才清空列表。等關閉完成，再放行晚到的查詢。
  await $('tbody tr').first().waitFor({ state: 'detached' })
  await releaseSearch()
  assert.equal(await page.evaluate(() => logReads.length), 1)
  assert.equal(await $('tbody tr').count(), 0)
  await $('#all').click()
  await $('#search').fill('外掛已收到')
  await $('tbody tr').first().waitFor()
  await page.evaluate(() => send({
    loading: 'error', logError: true,
    unsaved: [{ time: session.updated, source: '資料表', stage: '重新載入', result: '載入失敗' }],
  }))
  assert.equal(await $('tbody tr').count(), 14)
  assert.equal(await $('#search').isDisabled(), true)
  await snap('journal')
  await $('#close').click()
  assert.equal(await $('#all').isDisabled(), true)
  assert.equal(await $('.entry').count(), 11)
  for (const width of [1200, 900, 899, 390, 345]) {
    await page.setViewportSize({ width, height: 720 })
    await snap('error-' + width)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await page.setViewportSize({ width: 1200, height: 688 })
  await page.evaluate(() => send({ logError: false, logRevision: 1, unsaved: [] }))
  assert.equal(await $('.entry').count(), 10)
  assert.equal(await $('.activity .scope').inputValue(), '100000')
  await page.evaluate(() => { window.readFailure = true; send({ logRevision: 2 }) })
  await $('.events .empty').waitFor()
  assert.equal(await $('.events').textContent(), '日誌讀取失敗')
  await page.evaluate(() => send({
    qq: 'offline', configError: '設定檔損毀，請修復。',
    groups: [], saved: { replies: [], codes: [] }, active: { replies: [], codes: [] }, watching: [], chats: {},
  }))
  assert.equal(await $('#groups-state').textContent(), '尚未連線')
  assert.equal(await $('.messages').textContent(), '尚未選擇追蹤群組')
  assert.equal(await $('#apply').isDisabled(), true)
  await page.evaluate(() => notice({ type: 'disconnected' }))
  assert.deepEqual(await $('.lamp').allTextContents(), ['未知', '未知', '連線中斷'])
  await page.evaluate(() => notice({ type: 'occupied' }))
  assert.equal(await $('#unavailable').textContent(), 'BNAuth QQBot 後台已開啟。')
  assert.equal(await $('main').count(), 0)
  await unmount()
  assert.equal(await page.evaluate(() => window.released), true)
  await page.evaluate(() => {
    const root = document.querySelector('#root')
    root.style.margin = '76px 0 0 182px'
    const snapshot = { ...session, loading: 'idle', configError: '', table: { path: session.table.path, status: 'error', errors: ['找不到資料表。'] } }
    window.unmount = qqbot.mount(root, {
      subscribe(fn) { fn({ type: 'state', state: snapshot }); return () => {} },
      async logGroups() { return [] }, async logs() { return [] },
    })
  })
  assert.equal(await $('#feedback').textContent(), '尚未選擇追蹤群組')
  assert.equal(await $('#state').textContent(), '資料表未載入')
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight))
  await snap('first-start')
  await unmount()

  // 套用中重開。後端先通知生效清單，再通知套用結束。
  await page.evaluate(() => { window.readFailure = false })
  await mount()
  const checked = () => $('.group:has(input:checked) small').allTextContents()
  await repliesBox.first().uncheck()
  await codesBox.first().uncheck()
  await $('#apply').click()
  await page.evaluate(() => { unmount(); openDashboard(); finish(true) })
  assert.deepEqual(await checked(), ['100000'])
  assert.equal(await $('#group').inputValue(), '100000')

  // 新清單已寫入，但套用失敗。重開及取消編輯都以仍生效的清單為準。
  await codesBox.nth(2).click()
  await $('#apply').click()
  await page.evaluate(() => { unmount(); openDashboard() })
  assert.equal(await $('#feedback').textContent(), '套用中')
  assert.equal(await $('.group input').first().isDisabled(), true)
  await page.evaluate(() => { send({ saved: { replies: ['100000'], codes: ['200000'] } }); finish(false) })
  assert.deepEqual(await checked(), ['100000'])
  await page.evaluate(() => { unmount(); openDashboard() })
  assert.deepEqual(await checked(), ['100000'])
  await codesBox.nth(2).click()
  assert.equal(await $('#apply').textContent(), '重試')
  await $('#cancel').click()
  assert.deepEqual(await checked(), ['100000'])
  await unmount()

  // W11S 的 Desktop 標題、側欄與右側留白會壓縮外掛可用空間。
  await mount()
  await page.evaluate(() => {
    session.chats['99999'].at(-1).nickname = '一個比平常長的群聊暱稱'
    session.chats['99999'].at(-2).nickname = 'BNAuth QQBot（模擬）'
    session.groups[3].name = '湖畔釣魚社週五夜間活動群'
    send({ table: { ...session.table, path: 'C:\\Users\\Tester\\Desktop\\測試環境\\BNAuth_QQBot\\alias.json' } })
  })
  for (const width of [1224, 900, 930]) {
    const wide = width === 1224
    await page.setViewportSize(wide ? { width: 1440, height: 830 } : { width: 1280, height: 700 })
    await $('#root').evaluate((root, w) => {
      root.style.margin = w === 1224 ? '64px auto 0' : '64px 0 0 316px'
      root.style.width = w + 'px'
    }, width)
    const columns = await $('.layout section').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
    assert.equal(new Set(columns).size, 1)
    const main = await $('main').boundingBox()
    assert.equal(main.width, width)
    const nameHeights = await $('.line b').evaluateAll(nodes => nodes.map(n => n.clientHeight))
    assert.equal(new Set(nameHeights).size, 1)
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight))
    assert.deepEqual(await $('main, header, section, .list, .messages, .events, .path, button').evaluateAll(nodes =>
      nodes.filter(node => node.scrollWidth > node.clientWidth).map(node => node.id || node.className)), [])
    for (const selector of ['h1', '.status.restricted', '#apply', '#cancel', '#all', '#reload', '#replies']) {
      const box = await $(selector).boundingBox()
      assert.ok(box && box.x >= main.x && box.x + box.width <= main.x + width && box.y >= main.y && box.y + box.height <= page.viewportSize().height, selector)
    }
    await snap('w11s-' + width)
  }
  await $('#reload').click()
  assert.match(await $('#state').textContent(), /已停用/)
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight))
  await snap('w11s-reload')
  await unmount()

  // 按套用後立刻收匣，頁面未看到處理中的快照。還原後才收到舊連線的回覆。
  await page.evaluate(() => {
    const state = structuredClone(session)
    const delayed = Promise.withResolvers()
    let watches = 0
    window.saves = 0
    window.restore = () => {
      document.dispatchEvent(new Event('freeze'))
      document.dispatchEvent(new Event('resume'))
    }
    window.releaseOld = () => delayed.resolve()
    const api = qqbot.connect({
      async fetch(url, { body, signal }) {
        const route = url.split('/').pop()
        if (route === 'watch') {
          watches++
          return new Response(new ReadableStream({ start(stream) {
            const packet = { revision: watches, notice: { type: 'state', state } }
            stream.enqueue(new TextEncoder().encode(JSON.stringify(packet) + '\n'))
            signal.addEventListener('abort', () => stream.close())
          } }))
        }
        if (route === 'apply') {
          saves++
          state.active = state.saved = JSON.parse(body)
          state.watching = watching(state.active)
          await delayed.promise
        }
        if (route === 'logs') {
          if (watches === 1) await delayed.promise
          return Response.json({ data: [{ time: state.updated, source: '追蹤群組', stage: '選群', result: '已生效' }] })
        }
        return Response.json({ data: [] })
      },
    })
    window.unmount = qqbot.mount(document.querySelector('#root'), api)
  })
  await codesBox.nth(2).click()
  await $('#apply').click()
  await page.evaluate(() => restore())
  await page.evaluate(() => releaseOld())
  await $('#feedback').filter({ hasText: '已生效' }).waitFor()
  assert.equal(await $('#apply').isDisabled(), true)
  assert.equal(await page.evaluate(() => saves), 1)
  await $('.events .entry').waitFor()
  await unmount()
  assert.deepEqual(errors, [])

  // 同一個 WebView 來源開兩頁。凍結不釋鎖，原頁退出後新頁沿用瀏覽器識別。
  const openTab = async () => {
    const tab = await context.newPage()
    await tab.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await tab.goto('http://localhost/qqbot')
    await tab.addScriptTag({ content: bundle.outputFiles[0].text })
    const result = await tab.evaluate(() => new Promise(resolve => {
      const api = qqbot.connect({
        async fetch(path, opts) {
          if (path.endsWith('/watch')) {
            resolve(opts.headers['x-qqbot-browser'])
            return new Response(new ReadableStream())
          }
          return new Response()
        },
      })
      api.subscribe(event => resolve(event.type))
    }))
    return { tab, result }
  }
  const first = await openTab()
  assert.match(first.result, /^[\da-f-]{36}$/)
  const devtools = await context.newCDPSession(first.tab)
  await devtools.send('Page.setWebLifecycleState', { state: 'frozen' })
  const second = await openTab()
  assert.equal(second.result, 'occupied')
  await first.tab.close()
  const third = await openTab()
  assert.equal(third.result, first.result)
  await second.tab.close()
  await third.tab.close()
  console.log('Chrome', browser.version(), '單頁後台離線畫面驗收通過')
} finally {
  await browser.close()
}
