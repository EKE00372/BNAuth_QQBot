import { botTitle } from '../contracts.js'

// Only fixed UI markup belongs here. QQ data is inserted as text in the mounted view.
export const layout = `
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <symbol id="users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.7"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 4.6a3.6 3.6 0 0 1 0 6.8M18 14.4a5 5 0 0 1 4 5.6"/></symbol>
    <symbol id="search-icon" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7.4"/><path d="m16.2 16.2 5 5"/></symbol>
    <symbol id="next" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></symbol>
    <symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/></symbol>
    <symbol id="tick" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="m7.5 12 3.2 3.2 5.8-6.3"/></symbol>
    <symbol id="minus" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M8 12h8"/></symbol>
    <symbol id="warn" viewBox="0 0 24 24"><path d="m10.2 4-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.8-3l-8-14a2 2 0 0 0-3.6 0ZM12 10v4m0 3v.3"/></symbol>
    <symbol id="info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/></symbol>
    <symbol id="chat" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1-5a9 9 0 1 1 17-4Z"/><path d="M8 12h.1m3.9 0h.1m3.9 0h.1" stroke-width="2.4"/></symbol>
    <symbol id="pulse" viewBox="0 0 24 24"><path d="M2 12h5l3-9 4 18 3-9h5"/></symbol>
    <symbol id="err" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="m9 9 6 6m-6 0 6-6"/></symbol>
    <symbol id="x" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></symbol>
    <symbol id="calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></symbol>
    <symbol id="check" viewBox="0 0 24 24"><path d="m5 12 4.6 4.6L19 7"/></symbol>
    <symbol id="folder" viewBox="0 0 24 24"><path d="M3 18V6c0-1.2.8-2 2-2h5l2 3h7c1.1 0 2 .9 2 2v2M3 18l2.5-7H22l-2.5 7q-.5 2-2.5 2H5q-2 0-2-2Z"/></symbol>
    <symbol id="db" viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8.5" ry="3.3"/><path d="M3.5 5v14c0 4.4 17 4.4 17 0V5M3.5 12c0 4.4 17 4.4 17 0"/></symbol>
    <symbol id="reload-icon" viewBox="0 0 24 24"><path d="M20.5 10a8.5 8.5 0 1 0-.8 6M20.5 4.5v6h-6"/></symbol>
    <symbol id="reply-icon" viewBox="0 0 24 24"><path d="m10 5-7 6 7 6v-4c5 0 8 1 11 6-1-8-4-10-11-10Z"/></symbol>
    <symbol id="image-icon" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 18 5-5 3 3 5-6 4 4"/></symbol>
  </defs>
</svg>
<main class="sheet" lang="zh-Hant">
  <header>
    <div class="brand">
      <div class="logo"><svg viewBox="0 0 44 44" width="40" height="40" aria-hidden="true"><path fill="#fff" d="M22 3 37 9v10q0 13-15 21Q7 32 7 19V9Z"/><path fill="#eb487b" d="M13 19c0-5 4-8 9-8s9 3 9 8-4 8-9 8h-2l-5 3 1-5q-3-2-3-6Z"/><circle cx="22" cy="18" r="2.6" fill="white"/><path d="M22 19v3" stroke="#fff" stroke-linecap="round" stroke-width="2.5"/></svg></div>
      <div><h1>${botTitle}</h1>
        <div class="caption">LuckyLilliaBot · <span id="version"></span></div>
      </div>
    </div>
    <div class="health" aria-label="目前狀態">
      <div class="state">QQ 連線<span class="lamp dim">未知</span></div>
      <div class="state">外掛運行<span class="lamp dim">未知</span></div>
      <div class="state">監看頁連線<span class="lamp dim">未知</span></div>
      <div class="stamp"><svg class="i"><use href="#clock"/></svg>最後更新 <time>—</time></div>
    </div>
  </header>
  <div class="layout">
    <section class="groups" aria-labelledby="groups">
      <div class="banner"><h2 id="groups"><svg class="i"><use href="#users"/></svg>追蹤群組</h2><span id="amount" aria-live="polite">已選 0 / 0</span></div>
      <div class="controls">
        <label class="search"><svg class="i"><use href="#search-icon"/></svg><input type="search" aria-label="搜尋群名或群號" placeholder="搜尋群名或群號" autocomplete="off"></label>
        <span title="自動回覆">回覆</span><span title="自動發碼">發碼</span>
      </div>
      <p id="groups-state" role="status"></p>
      <button type="button" id="retry-list" hidden><svg class="i"><use href="#reload-icon"/></svg><span>載入失敗，請重試。</span></button>
      <div class="list" role="group" aria-label="追蹤群組，可多選">
        <p id="empty" hidden>查無群組</p>
      </div>
      <div class="actions">
        <span id="feedback" role="status"></span>
        <button id="cancel" type="button">取消</button>
        <button id="apply" type="button" class="primary"><svg class="i"><use href="#check"/></svg><span>套用</span></button>
      </div>
    </section>
    <section class="convo" aria-labelledby="chat-title">
      <div class="banner">
        <h2 id="chat-title"><svg class="i"><use href="#chat"/></svg>群聊動態</h2>
        <label class="pick" hidden>
          <span id="avatar" aria-hidden="true"></span>
          <select id="group" aria-label="切換追蹤群"></select>
          <svg class="i chev"><use href="#next"/></svg>
        </label>
      </div>
      <div class="messages" tabindex="0" aria-label="群聊訊息"></div>
    </section>
    <section class="activity" aria-labelledby="log-title">
      <div class="banner">
        <h2 id="log-title"><svg class="i"><use href="#pulse"/></svg>處理紀錄</h2>
        <button class="go" id="all" aria-haspopup="dialog">完整日誌<svg class="i"><use href="#next"/></svg></button>
      </div>
      <div class="filters">
        <label class="filter"><svg class="i lead"><use href="#users"/></svg><select class="scope" aria-label="處理紀錄群組"><option value="">全部群組</option></select><svg class="i chev"><use href="#next"/></svg></label>
        <label class="filter period"><svg class="i lead"><use href="#calendar"/></svg><span>全部時間</span><input type="date" class="date" aria-label="處理紀錄時間"><svg class="i chev"><use href="#next"/></svg></label>
      </div>
      <div class="write-error" role="status" hidden><svg class="i"><use href="#err"/></svg>日誌寫入失敗<small></small></div>
      <div class="events" aria-label="最近 10 筆處理紀錄" aria-live="polite"></div>
    </section>
  </div>
  <section class="table row" aria-labelledby="data">
    <div>
      <div class="summary">
        <h2 id="data"><svg class="i"><use href="#db"/></svg>資料表</h2>
        <span class="loaded busy" role="status"><svg class="i"><use href="#tick"/></svg><span id="state">載入中</span></span>
      </div>
      <div class="detail">
        <div class="path"><svg class="i"><use href="#folder"/></svg><span></span></div>
        <div class="stamp"><svg class="i"><use href="#clock"/></svg><span id="last">上次成功載入</span><time>—</time></div>
      </div>
    </div>
    <p class="detail-error" hidden></p>
    <span class="table-tools">
      <button id="reload" type="button"><svg class="i"><use href="#reload-icon"/></svg>重新載入</button>
      <button id="replies" type="button" aria-haspopup="dialog"><svg class="i"><use href="#reply-icon"/></svg><span>自動回覆（0）</span></button>
    </span>
  </section>
</main>
<dialog id="history" aria-labelledby="history-title">
  <div class="banner">
    <h2 id="history-title"><svg class="i"><use href="#pulse"/></svg>完整日誌</h2>
    <button class="close" id="close" aria-label="關閉完整日誌"><svg class="i"><use href="#x"/></svg></button>
  </div>
  <div class="filters">
    <label class="query"><svg class="i"><use href="#search-icon"/></svg><input id="search" type="search" placeholder="搜尋處理紀錄" aria-label="搜尋處理紀錄" autocomplete="off" autofocus></label>
    <label class="filter"><svg class="i lead"><use href="#users"/></svg><select class="scope" aria-label="完整日誌群組"><option value="">全部群組</option></select><svg class="i chev"><use href="#next"/></svg></label>
    <label class="filter period"><svg class="i lead"><use href="#calendar"/></svg><span>全部時間</span><input type="date" class="date" aria-label="完整日誌時間"><svg class="i chev"><use href="#next"/></svg></label>
  </div>
  <div class="write-error" role="status" hidden><svg class="i"><use href="#err"/></svg>日誌寫入失敗<small></small></div>
  <div class="archive">
    <table>
      <thead><tr><th>時間</th><th>來源</th><th>處理階段</th><th>結果</th><th>摘要</th></tr></thead>
      <tbody></tbody>
    </table>
    <p id="none" class="empty" hidden>查無處理紀錄</p>
  </div>
  <div class="foot"><span id="count" role="status"></span></div>
</dialog>
<dialog id="reply-dialog" aria-labelledby="reply-title">
  <div class="banner">
    <h2 id="reply-title"><svg class="i"><use href="#reply-icon"/></svg>自動回覆</h2>
    <span id="enabled-count" aria-live="polite"></span>
    <button class="close" aria-label="關閉自動回覆"><svg class="i"><use href="#x"/></svg></button>
  </div>
  <div class="rule-head">
    <span>啟用</span>
    <div class="commands"><span>指令一</span><span>指令二</span></div>
    <span>回覆內容</span><span>操作</span>
  </div>
  <div id="rule-list"></div>
  <div class="actions">
    <button id="rule-add">新增</button>
    <span id="rule-status" role="status"></span>
    <button id="rule-cancel">取消</button>
    <button id="rule-apply" class="primary">套用</button>
  </div>
</dialog>
`
