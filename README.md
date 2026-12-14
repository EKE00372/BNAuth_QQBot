<h1 align="center">BNAuth_QQBot</h1>

<p align="center">
  在同一頁追蹤 QQ 群、查看群聊與處理紀錄，依本機資料表自動回覆八位對齊碼和一句詩。
</p>

<p align="center">
  Windows 11 x64　·　<a href="https://github.com/LuckyLilliaDev/LuckyLilliaBot/releases/tag/v9.0.13">LuckyLilliaBot Desktop v9.0.13</a>　·　NTQQ 1.1.9
</p>

![BNAuth_QQBot 後台預覽，群聊中示範回覆八位對齊碼與詩句，以及查詢 PTR 測試指南](preview.png)

<p align="center"><sub>圖中的 <code>!測試</code> 為自訂回覆示意，0.3.4 尚未支援。</sub></p>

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
3. 在 **插件 → 本地安装 → 扫描** 找到 **BNAuth_QQBot**，信任並啟用。
4. 開啟 **BNAuth_QQBot**，勾選群組並按 **套用**。若顯示「宿主限制」，請檢查外掛的生效範圍。

> **舊資料夾改名**　完全退出 Desktop，將 `QQBot` 改名為 `BNAuth_QQBot`，再執行其中的 `安裝.cmd`。核對新舊路徑後輸入 `Y`，原設定和資料會保留。

## 日常使用

外掛啟用期間，每群暫存最近 **20 則**訊息。切換頁面或收至系統匣後仍會運行。要停止處理，請在「插件」停用 BNAuth_QQBot。

| 操作 | 做法 |
| --- | --- |
| 查看日誌 | 在「處理紀錄」按 **完整日誌**，可按群組或日期篩選。 |
| 更新資料表 | 將 `alias.json` 放入 `BNAuth_QQBot\`，按後台底部的 **重新載入**。 |
| 修改詩句 | 編輯 `BNAuth_QQBot\poem.txt`，以 UTF-8 保存，每行一句。完成後重載外掛。 |
| 更新外掛 | 只替換整個 `BNAuth_QQBot\plugin\`，再到 **插件 → BNAuth_QQBot → 重载**。 |

> 只監看群聊時可省略 `alias.json`，回覆會發到群內。

## 資料表

* 自動發碼：請用 BNAuth 匯出 `alias.json`，別名即為 Bot 的要碼指令，固定為 "-" 開頭
  * 指令固定以 `-` 開頭，別名未包含此前綴時，BNAuth_QQBot 會自動補上。例如：別名 `1477` 對應指令 `-1477`。
* 自動回覆：在 BNAuth_QQBot 後台設定指令及對應回覆，指令固定以 `!` 開頭。
* BNAuth_QQBot 只會回覆與資料表中指令文字**完全相符**的**單行純文字訊息**，不接受空白、換行、圖片、引用或 @ 提及。
* BNAuth_QQBot 只回覆群聊，不回覆私訊。
* 所有群組共用 2 秒回覆間隔（GCD），期間收到的指令會排隊處理。