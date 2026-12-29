# Virtual NT9 R6.5

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · 輸入 / 自訂 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

把閒置手機變成 Mac 的五鍵遙控鍵盤。橫向網頁可以叫回代理工作階段、切換桌面、開啟應用程式、移動指標及控制聽寫。操作由 Mac 上的本機 Host 執行。

**測試通過** · ARM64 (macOS) · Intel x64 (Linux)

[快速開始](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="真實英文手機介面的代理面板，連上模擬 Mac 並顯示範例工作階段。"> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="工作區、可直達的桌面和返回格。"> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="魔法鍵的兩個應用程式和六個常用語。"> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="全幅觸控板與五個側鍵"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="聽寫觸控板與四角操作"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="設定總覽與試音入口。"></pre>

[↔ 左右滑動 · 下載互動畫廊](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · [螢幕截圖](#screenshots)由 Playwright Chromium 在暫時的回送環境以 844×390 CSS 像素擷取。USB-C 是介面對此連線的標記，模擬環境未開啟 Wi-Fi。擷取過程未使用實體手機、系統輸入或真實麥克風。

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## 安裝 Mac Host

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

還沒安裝命令列工具時，請先執行 `xcode-select --install`。

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

在 macOS **系統設定 → 隱私權與安全性 → 輔助使用**中允許啟動 NT9 的終端機，變更後重啟 Host。用 `doctor` 檢查權限及可用的桌面。先加 `--dry-run` 演練，此時 Mac 不會執行操作。請保持 Host 終端機開啟。

## 連接手機

### Android USB-C

在 Mac 安裝 Android Platform-Tools。在 Android 啟用 USB 偵錯，接上傳輸線，在手機上允許這部 Mac。用一個終端機啟動 NT9，再用另一個執行 `adb reverse`。在 Android Chrome 開啟 `http://localhost:9909/r6/`。重新接線後視需要重設轉送。

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi HTTPS

使用同一個可信任的區域網路。iPhone 用 Safari，Android 可用 Chrome。請將範例 IP 換成 Mac 的私有 IPv4 位址。Wi-Fi 使用 `en0` 時，可用 `ipconfig getifaddr en0` 查詢。只將 `.nt9/tls/nt9-ca.crt` 傳到手機。Android 將它安裝為 CA 憑證。iPhone 在**設定 → 一般 → VPN 與裝置管理**安裝描述檔，再到**一般 → 關於本機 → 憑證信任設定**啟用完整信任。開啟 NT9 列出的 HTTPS 位址。IP 變更後重新產生憑證，並在新位址配對。

命令使用 macOS 的 OpenSSL 建立憑證，並透過 `--usb` 保留 USB 入口。

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### 低功耗藍牙

在 Host 啟動命令加上 `--ble`。Mac 如要求藍牙權限，請允許。先透過 USB 或 HTTPS 載入實際頁面並配對。在支援 Web Bluetooth 的瀏覽器（例如 Android Chrome）開啟**設定 → 連線 → 藍牙**，選 NT9 並接受可能出現的系統配對提示。找不到裝置時，以 `status` 查 `bluetooth` 狀態。BLE 用於控制和選用音訊，網頁本身透過 USB 或 HTTPS 載入，快取後的 USB 頁面可離線開啟。USB 斷線時可視情況切到已授權的藍牙裝置。iPhone Safari 使用 HTTPS。[連線細節][connections]

## 配對並開始使用

1. 開啟符合目前連線的 QR Code 連結，或在手機輸入 8 個字元的配對碼。在 Host 終端機按 `p` 可產生新碼。配對碼限用一次，120 秒後過期。
2. 比對手機與 Mac 的六位數。吻合時在 Host 終端機輸入 `y`，否則輸入 `n`。配對後可選擇連線、麥克風、主題和介面語言，再點**開始使用**。首次使用先保留 **Mac 麥克風**。
3. 使用同一個瀏覽器位址重新連線。USB 和 HTTPS 是不同來源，可能各有一筆登記。同一時間只允許一個手機頁面控制。先停止演練，再把啟動命令的 `--dry-run` 移除並重啟，以暫用文件試鍵。

在終端機用 `s` 看狀態，`q` 停止。汰換手機時列出裝置，把下列 `DEVICE_ID` 換成每筆舊登記的 ID 並撤銷。Host 終端機的 `r` 可撤銷全部。移除 NT9 時先停止服務，按需要刪除本機狀態目錄及手機的 CA。若終端機的輔助使用權限僅供 NT9 使用，也可撤回。

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## 使用五個按鍵

| 按鍵 | 手勢與效果 |
| --- | --- |
| **代理** | 橫滑每列瀏覽終端機。點 Desktop 切換至已開啟的應用程式，點 Next 輪換終端機，到列尾點 Restore 還原工作階段。 |
| **工作區** | 點一下再選可直達的桌面。在 250 ms 內連點工作區鍵兩次可返回。沒有第 9 個桌面時，第 9 格為**返回**。未啟用直達快速鍵時，可使用已支援的左右切換。在**鍵盤 → 鍵盤快速鍵 → Mission Control**啟用直達。 |
| **魔法鍵** | 點一下顯示**瀏覽器**、**編輯器**與六個常用語。確認切到應用程式後會顯示觸控板及六個控制項。瀏覽器可上一頁、下一頁、重新載入、移至網址列、開啟或關閉分頁。長按對應按鈕可切換分頁、強制重載、複製網址、開新視窗或重開分頁。編輯器可復原、全選、拷貝、貼上、換行和儲存。 |
| **輸入** | 點一下開啟觸控板，300 ms 內點兩下開啟虛擬鍵盤。點標題 ⇄ 切換。觸控板上按返回鍵退出，按住 600 ms 傳送 Esc。 |
| **聽寫** | 豆包 `dual` 模式下，輕點切換，按住 500 ms 開始按住說話，放開即停止。預設未設定快速鍵，請配合 Mac 聽寫應用程式設定。 還原 · ⌥⌫ · 退格 · 換行 |

**觸控板** ↓ 返回 → 中鍵 → 右鍵 → 左鍵 → 聽寫

按住左鍵，另一指滑動選取，可反覆抬指換位。雙指捲動，單指停留 450 ms 也能拖曳。

**魔法鍵 2/2** · 向左滑或點標題開啟第二頁。九格可分別綁定應用程式、快速鍵或短語。設定位置為 **設定 → 快速鍵 → 自訂 · 3×3**

**代理設定。** 預設固定 Claude Code、Codex 和 Pi，第四欄可以切換。啟動或恢復會話需另裝適用的 CLI 和 tmux。用 `node bin/nt9.mjs config` 編輯 Host 設定。NT9 只記錄可確認焦點的終端機位置，部分視窗或背景分頁可能無法直達。[回溯細節][recall]

## 各自設定兩種語言

- **介面**採用手機瀏覽器內儲存的 NT9 選擇。在配對頁、初始設定或**設定 → 進階設定 → 一般**選擇，每頁列出三種。預設為英文。
- **常用語**由 Host 另外儲存，在**設定 → 進階設定 → 按鍵 → 六個常用語**選擇，也預設為英文。六句依序為修測、進度、收到、同意、複查、繼續。點一下短語只輸入文字，按住 500 ms 會加上 Return。無法確認草稿時會重新輸入整句再送出。角落的語言代碼代表輸入語言和介面不同。在設定頁點選某句可在 Mac 上編輯，留白儲存可還原預設。[語言細節][i18n]

兩個選項都提供同樣的 11 種語言。

## 設定聽寫與音訊

使用 Mac 麥克風時，編輯 Host 設定中的 `dictate`。豆包的 `dual` 使用 `rightalt+space` 和 `rightcmd`。其他 Mac 模式有 `toggle`（一個快速鍵）、`startstop`（兩個快速鍵）及 `hold`（僅按住說話）。回覆只代表快速鍵已派送，請看 Mac 聽寫程式的實際錄音狀態。

使用選用的**手機麥克風**需要瀏覽器支援收音及 WebCodecs Opus。Mac 的即時聽寫需要 libopus、BlackHole 2ch 及豆包 `dual` 模式。只在豆包選 BlackHole 2ch，維持系統預設輸入和輸出。在**設定 → 試音**允許瀏覽器使用麥克風，完成 5 秒的音量測試後，在聲音設定中選**手機**。輕點聽寫鍵啟停，或按住後放開即停。請保持頁面可見。單次約限 149 秒。要切回時選 **Mac**，並將豆包恢復為自動偵測。[音訊接入與驗證][mic]

<a id="screenshots"></a>

## 螢幕截圖

1. [真實英文手機介面的代理面板，連上模擬 Mac 並顯示範例工作階段。](docs/screenshots/03-agent.png)
2. [工作區、可直達的桌面和返回格。](docs/screenshots/05-workspace.png)
3. [魔法鍵的兩個應用程式和六個常用語。](docs/screenshots/06-magic.png)
4. [全幅觸控板與五個側鍵](docs/screenshots/07-input.png)
5. [聽寫觸控板與四角操作](docs/screenshots/09-dictate.png)
6. [設定總覽與試音入口。](docs/screenshots/10-settings.png)

## 測試與限制

[R6.4 · Mi 8](docs/R6.4.md) · [Agent](docs/screenshots/r64-agent.png) · [Restore](docs/screenshots/r64-restore.png) · [R4 · Mac M4][r4]

```sh
npm ci
npx --no-install playwright-core install chromium webkit
npm test
npm run test:server
node --test --test-concurrency=1 --test-skip-pattern='no clipping or scrolling in any view' test/ui/client.test.mjs test/ui/i18n.test.mjs
node docs/capture-screenshots.mjs
node docs/verify-readmes.mjs
```

[截圖腳本](docs/capture-screenshots.mjs)使用儲存庫內的頁面及測試替身，[文件檢查](docs/verify-readmes.mjs)可離線執行。前面的快速開始命令適用於實際安裝。`npm run test:host` 與 `npm run test:live` 可能影響前景桌面，請只在確定要實測 Mac 時執行。[歷史工程指南（簡中）][history]

## 致謝與授權

感謝 [ws][ws] 維護者提供隨附的 WebSocket 伺服器（[MIT 授權][ws-license]），以及 [Playwright][playwright] 提供瀏覽器測試工具（Apache-2.0，僅供開發）。NT9 使用 Node.js 和 macOS 系統框架。Android Platform-Tools、tmux、代理 CLI、豆包、libopus 和 BlackHole 是獨立的選用工具或整合項目。[重用說明][reuse]

NT9 儲存庫沒有專案層級的授權檔。隨附程式碼保留上游授權聲明。

[r4]: docs/R4.md
[connections]: reports/R2-CONNECTIONS.md
[recall]: reports/R4-RECALL.md
[i18n]: reports/R4-I18N.md
[mic]: reports/PHONE-MIC.md
[history]: docs/engineering-guide-2026-12-28.zh-CN.md
[ws]: https://github.com/websockets/ws
[ws-license]: server/vendor/ws/LICENSE
[playwright]: https://playwright.dev/
[reuse]: reports/M1-host-and-reuse.md
