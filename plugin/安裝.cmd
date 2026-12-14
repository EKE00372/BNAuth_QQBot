@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "QQBOT_SETUP=%~f0"
powershell.exe -NoLogo -NoProfile -NonInteractive -Command "$cmd=[IO.File]::ReadAllText($env:QQBOT_SETUP); & ([scriptblock]::Create(($cmd -split '(?m)^:check\r?$',2)[1]))"
if "%errorlevel%"=="10" goto create
if errorlevel 1 goto failed
exit /b 0

:create
mklink /J "%~dp0..\LuckyLilliaBot\bin\llbot\data\plugins\bnauth-qqbot" "%~dp0plugin"
if errorlevel 1 goto failed
echo 已建立 BNAuth_QQBot 連接點。請在宿主的「插件」→「本地安装」按「扫描」。
exit /b 0

:failed
echo 安裝未完成。
pause
exit /b 1

:check
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetDirectoryName($env:QQBOT_SETUP)
$plugin = [IO.Path]::Combine($root, 'plugin')
$desktop = [IO.Path]::GetFullPath([IO.Path]::Combine($root, '..\LuckyLilliaBot'))
$hostDir = [IO.Path]::Combine($desktop, 'bin\llbot')
$plugins = [IO.Path]::Combine($hostDir, 'data\plugins')
$link = [IO.Path]::Combine($plugins, 'bnauth-qqbot')
try {
    if (![IO.File]::Exists("$desktop\LuckyLillia.exe") -or ![IO.Directory]::Exists($hostDir)) {
        throw "找不到完整的 LuckyLilliaBot，請確認兩個資料夾並排放置。應在 $desktop"
    }
    if (![IO.File]::Exists("$plugin\package.json") -or ![IO.File]::Exists("$plugin\lib\index.js")) {
        throw "找不到完整的 BNAuth_QQBot 外掛，請重新解壓。應在 $plugin"
    }
    [void][IO.Directory]::CreateDirectory($plugins)
    $old = Get-Item -LiteralPath $link -Force -ErrorAction SilentlyContinue
    if (!$old) { exit 10 }
    if ($old.LinkType -ne 'Junction' -or !$old.Target) {
        throw "已有同名實體目錄、檔案或其他類型的連結，已保留原檔。$link"
    }
    $target = [string]$old.Target
    if ($target.TrimEnd('\') -eq $plugin) {
        Write-Host "連接點已正確指向 $plugin"
        exit 0
    }
    Write-Host "舊位置 $target"
    Write-Host "新位置 $plugin"
    Write-Host '只更新連接點，保留兩邊的檔案。輸入 Y 確認，其他輸入取消。'
    if ([Console]::ReadLine() -ne 'Y') {
        Write-Host '已取消。'
        exit 0
    }
    $checked = Get-Item -LiteralPath $link -Force
    if ($checked.LinkType -ne 'Junction' -or [string]$checked.Target -ne $target) {
        throw "連接點已變更。請重新執行安裝。$link"
    }
    [IO.Directory]::Delete($link, $false)
    exit 10
} catch {
    Write-Host $_.Exception.Message
    exit 1
}
