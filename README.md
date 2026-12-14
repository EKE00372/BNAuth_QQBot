<h1 align="center">BNAuth QQBot</h1>

<p align="center">
  在同一頁追蹤 QQ 群、查看群聊與處理紀錄，依本機資料表自動回覆八位對齊碼和一句詩。
</p>

<p align="center">
  Windows 11 x64　·　<a href="https://github.com/LuckyLilliaDev/LuckyLilliaBot/releases/tag/v9.0.13">LuckyLilliaBot Desktop v9.0.13</a>　·　NTQQ 1.1.9
</p>

![BNAuth QQBot 單頁後台預覽，使用模擬資料展示追蹤群組、群聊動態、處理紀錄與資料表](preview.png)

## 安裝與啟用

<details>
<summary>從原始碼打包（已有 ZIP 可略過）</summary>

安裝 Node.js 24 和 npm 11，在專案根目錄開啟 `cmd.exe`，執行以下命令。

```bat
cd plugin && npm ci && npm run package
```

離線測試通過後，安裝包會存到 `plugin\dist\bnauth-qqbot-<版本>.zip`。

</details>

1. 將 Desktop 和 QQBot 的 ZIP 解壓到同一層，讓 `LuckyLilliaBot\` 和 `QQBot\` 並排。執行 `QQBot\安裝.cmd`。
2. 啟動 `LuckyLilliaBot\LuckyLillia.exe`，啟用 **NTQQ 協議**並登入 QQ。
3. 在 **插件 → 本地安装 → 扫描** 找到 **BNAuth QQBot**，信任並啟用。
4. 開啟 **BNAuth QQBot**，勾選群組並按 **套用**。若顯示「宿主限制」，請檢查外掛的生效範圍。

## 日常使用

外掛啟用期間，每群暫存最近 **20 則**訊息。切換頁面或收至系統匣後仍會運行。要停止處理，請在「插件」停用 QQBot。

| 操作 | 做法 |
| --- | --- |
| 查看日誌 | 在「處理紀錄」按 **完整日誌**，可按群組或日期篩選。 |
| 更新資料表 | 將 `alias.json` 放入 `QQBot\`，按後台底部的 **重新載入**。 |
| 修改詩句 | 編輯 `QQBot\poem.txt`，以 UTF-8 保存，每行一句。完成後重載外掛。 |
| 更新外掛 | 只替換整個 `QQBot\plugin\`，再到 **插件 → BNAuth QQBot → 重载**。 |

> 只監看群聊時可省略 `alias.json`。回覆會發到群內，請只使用已退役的對齊資料。
