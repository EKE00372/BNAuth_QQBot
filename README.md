<h1 align="center">BNAuth QQBot</h1>

<p align="center">
  在同一頁追蹤 QQ 群、查看群聊與處理紀錄，依自訂指令自動回覆。
</p>

<p align="center">
  Windows 11 x64　·　<a href="https://github.com/LuckyLilliaDev/LuckyLilliaBot/releases/tag/v9.0.13">LuckyLilliaBot Desktop v9.0.13</a>　·　NTQQ 1.1.9
</p>

![BNAuth QQBot 後台預覽，群聊中示範回覆八位對齊碼與詩句，以及查詢 PTR 測試指南](preview.png)

## 安裝與啟用

從 [Releases](https://github.com/EKE00372/BNAuth_QQBot/releases) 下載 `BNAuth_QQBot-<版本>.zip`。

<details>
<summary>從原始碼打包（已有 ZIP 可略過）</summary>

安裝 Node.js 24 和 npm 11，在專案根目錄開啟 `cmd.exe`，執行以下命令。

```bat
cd plugin && npm ci && npm run package
```

離線測試通過後，安裝包會存到 `plugin\dist\BNAuth_QQBot-<版本>.zip`。

</details>

1. 將 Desktop 和外掛解壓到同一層，讓 `LuckyLilliaBot\` 和 `BNAuth_QQBot\` 並排。執行 `BNAuth_QQBot\安裝.cmd`。
2. 啟動 `LuckyLilliaBot\LuckyLillia.exe`，啟用 **NTQQ 協議**並登入 QQ。
3. 在 **插件 → 本地安装 → 扫描** 找到 **BNAuth QQBot**，信任並啟用。
4. 開啟 **BNAuth QQBot**，勾選群組並按 **套用**。若顯示「宿主限制」，請檢查外掛的生效範圍。

## 日常使用

外掛啟用期間，每群暫存最近 **20 則**訊息。切換頁面或收至系統匣後仍會運行。要停止處理，請在「插件」停用 BNAuth QQBot。

| 操作 | 做法 |
| --- | --- |
| 查看日誌 | 在「處理紀錄」按 **完整日誌**，可按群組或日期篩選。 |
| 設定自動回覆 | 按 **自動回覆 → 新增**，填入指令及回覆內容，按 **套用**。 |
| 更新資料表 | 將 `alias.json` 放入 `BNAuth_QQBot\`，按後台底部的 **重新載入**。 |
| 修改詩句 | 編輯 `BNAuth_QQBot\poem.txt`，以 UTF-8 保存，每行一句。完成後重載外掛。 |
| 更新外掛 | 只替換整個 `BNAuth_QQBot\plugin\`，再到 **插件 → BNAuth QQBot → 重载**。 |

## 自動回覆

每筆回覆可設定一或兩個指令。第一個必填，第二個選填，兩欄都會自動補上 `!`。例如填入 `測試` 和 `测试`，群內輸入 `!測試` 或 `!测试` 就會收到同一份回覆。繁簡字須分別設定，指令不可重複。

回覆可以包含文字、網址、Emoji、空格、換行和圖片。所有追蹤群共用 `BNAuth_QQBot\replies.json`，套用後立即生效。舊版單指令設定可直接沿用。

1. 需要圖片時，建立 `BNAuth_QQBot\images\`，直接放入 PNG、JPG、JPEG 或 GIF（含動圖）。檔名請避開 `]`。
2. 在回覆內容中按 **插入圖片** 選取檔案，或直接輸入 `[圖片:集合.gif]`。可只放圖片，也可穿插多張圖片和文字。
3. 按 **套用** 保存全部變更。日後用同名檔案替換圖片，下一次回覆就會使用新圖。
4. 自動回覆可獨立使用，無須提供 `alias.json`。

## 群聊指令

| 指令 | 回覆 |
| --- | --- |
| `!測試` | 依後台設定回覆自訂圖文。 |
| `-1477` | 依 BNAuth 匯出的 `alias.json` 自動發碼並附一句詩。別名若缺少 `-` 會自動補上，例如 `1477` 的指令是 `-1477`。 |

- **指令限制**
  - 只回覆已追蹤的群聊，不回覆私訊。
  - 只回覆 **完全相符的單行純文字**，區分大小寫。不接受空白、換行、圖片、引用或 @ 提及。
- **回覆規則**
  - 所有群組共用 **2 秒**回覆間隔（GCD）。
  - 同群的 `!` 和 `-` 分開回覆。
  - 同群同類指令在排隊期間合併。相同指令或同一筆規則的兩個指令只回覆一次，每位請求人只 @ 一次。不同規則分行回覆。
  - 同群再次使用相同的 `-` 指令，若先前的碼已由宿主受理且尚未刷新，改回覆倒數，例如「這個技能還沒有準備好，下個驗證碼還要 12 秒 @某人」。換碼後需重新下指令。
  - 若排隊期間已換碼，輪到發送時直接回覆新碼和詩句。
  - 變更並套用自動回覆後，取消所有群待發的 `!` 回覆。
  - 重新載入 `alias.json` 後，取消待發的 `-` 回覆。
  - 圖片在發送前遺失或無法讀取時，略過該指令並記錄錯誤，同批其他回覆照常發送。
