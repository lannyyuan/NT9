# Virtual NT9 R6.5

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · 入力 / カスタム 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

使っていないスマートフォンを、Mac を操作する 5 キーの入力パネルにします。横画面のウェブページからエージェントのセッションやデスクトップに戻り、アプリを開き、ポインターや音声入力を操作できます。各操作は Mac 上のローカル Host が実行します。

**動作確認済み** · ARM64 (macOS) · Intel x64 (Linux)

[クイックスタート](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="実際の英語版エージェント画面。模擬 Mac に接続し、サンプルのセッションを表示しています。"> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="移動可能なデスクトップと戻るボタン。"> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="2 種類のアプリと 6 つの定型文。"> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="トラックパッドと切り替わる側面キー"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="四隅に操作ボタンがある音声入力パッド"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="設定一覧とマイクのテスト。"></pre>

[↔ 左右にスワイプ · ギャラリーをダウンロード](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · [画面例](#screenshots)は Playwright Chromium を使い、ループバック接続で 844×390 CSS ピクセルの画面を撮影したものです。USB-C はこの接続に対する画面上の表示で、模擬環境では Wi-Fi が無効です。実機、システムへの入力、実際のマイクは使用していません。

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## Mac Host のインストール

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

コマンドラインツールがなければ先に `xcode-select --install` を実行します。

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

macOS の **システム設定 → プライバシーとセキュリティ → アクセシビリティ** で NT9 を起動するターミナルを許可し、変更したら Host を再起動します。`doctor` で権限や利用できるデスクトップを確認できます。まず `--dry-run` で起動すると、Mac に操作を送らずに試せます。Host のターミナルは開いたままにします。

## スマートフォンの接続

### Android の USB-C

Mac に Android Platform-Tools を入れます。Android の USB デバッグを有効にし、データ通信対応のケーブルをつないで、端末でこの Mac を許可します。一方のターミナルで NT9 を起動し、もう一方で `adb reverse` を実行します。Android の Chrome で `http://localhost:9909/r6/` を開きます。ケーブルをつなぎ直したときは、必要に応じて転送を設定し直します。

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi と HTTPS

同じ信頼できる LAN に接続します。iPhone では Safari、Android では Chrome を利用できます。例の IP を Mac のプライベート IPv4 に置き換えます。Wi-Fi が `en0` なら `ipconfig getifaddr en0` で調べられます。端末に送るファイルは `.nt9/tls/nt9-ca.crt` だけです。Android では CA 証明書としてインストールします。iPhone では **設定 → 一般 → VPN とデバイス管理** でプロファイルを入れ、**一般 → 情報 → 証明書信頼設定** で完全な信頼を有効にします。NT9 が表示した HTTPS アドレスを開きます。IP が変わったら証明書を作り直し、新しいアドレスでペア設定し直します。

macOS の OpenSSL で証明書を作り、`--usb` で USB の入口も残します。

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth Low Energy

Host 起動コマンドに `--ble` を追加し、Mac で求められた場合は Bluetooth を許可します。まず USB または HTTPS で実際のページを開いてペア設定します。Android の Chrome など Web Bluetooth 対応ブラウザーで **設定 → 接続 → Bluetooth** を開き、NT9 を選択します。システムから確認を求められたら許可します。見つからない場合は `status` の `bluetooth` を確認します。BLE は操作とオプションの音声を運びます。ページは USB または HTTPS で取得し、USB 版をキャッシュできればオフラインで開けます。USB が切れると、利用可能な許可済みの BLE 機器へ切り替えられる場合があります。iPhone の Safari は HTTPS を使います。[接続の詳細][connections]

## ペア設定と初期設定

1. 利用する接続の QR コードのリンクを開くか、スマートフォンで 8 文字のペア設定コードを入力します。Host のターミナルで `p` を入力すると新しいコードが発行されます。コードは 1 回限りで、有効時間は 120 秒です。
2. スマートフォンと Mac の 6 桁を照合します。一致したら Host のターミナルで `y`、異なる場合は `n` を入力します。接続、マイク、テーマ、表示言語を選び、**開始**をタップします。最初は **Mac のマイク**のまま試してください。
3. 同じブラウザーのアドレスを開くと再接続できます。USB と HTTPS は別オリジンで、登録も別になることがあります。同時に操作できるのは 1 ページです。試運転を停止してから `--dry-run` を外して再起動し、作業用の文書で操作を試します。

ターミナルの `s` は状態表示、`q` は終了です。端末を手放すときは一覧を表示し、下の `DEVICE_ID` を古い各登録の ID に置き換えて取り消します。Host ターミナルの `r` はすべて取り消します。撤去する場合は NT9 を停止し、不要になったローカル状態ディレクトリと端末の CA を削除します。ターミナルのアクセシビリティ許可が NT9 専用なら取り消せます。

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## 5 つのキーの使い方

| キー | 操作と効果 |
| --- | --- |
| **エージェント** | 行を横にスワイプして端末を表示します。Desktop でアプリに移動し、Next で端末を切り替え、行末の Restore でセッションを復元します。 |
| **ワークスペース** | タップして移動先のデスクトップを選びます。キーを 250 ms 以内に 2 回タップすると直前の場所に戻ります。デスクトップ 9 がなければ 9 番は**戻る**です。直接移動のショートカットがない場合は、利用できれば左右移動を使います。設定は **キーボード → キーボードショートカット → Mission Control** にあります。 |
| **マジックキー** | タップで**ブラウザ**、**エディタ**、6 つの定型文を表示します。アプリの切り替えが確認されると、トラックパッドと 6 個の操作が開きます。ブラウザでは戻る、進む、再読み込み、アドレス欄、新規タブ、タブを閉じる操作ができ、対応する長押しはタブ切り替え、強制再読み込み、URL コピー、新規ウインドウ、タブの再表示です。エディタでは取り消し、全選択、コピー、ペースト、改行、保存ができます。 |
| **入力** | タップでトラックパッド、300 ms 以内のダブルタップでキーボード。⇄ で切り替えます。パッドでは戻るキーで終了し、600 ms 長押しで Esc を送ります。 |
| **音声入力** | Doubao の `dual` では短く押すと開始・停止が切り替わり、500 ms 押すと押している間だけ入力できます。離すと終了します。初期状態ではショートカット未設定です。Mac の音声入力アプリに合わせて設定します。 元に戻す · ⌥⌫ · バックスペース · 改行 |

**トラックパッド** ↓ 戻る → 中ボタン → 右クリック → 左クリック → 音声入力

左クリックを押したまま別の指でドラッグします。2 本指でスクロール、450 ms 長押しでもドラッグできます。

**マジックキー 2/2** · 左スワイプかタイトルのタップで 2 ページ目へ。9 枠にアプリ、ショートカット、定型文を割り当てます。設定は **設定 → マジックキー → カスタム · 3×3**

**エージェントの設定。** 既定の固定列は Claude Code、Codex、Pi で、4 列目は切り替え可能です。セッションを開始・復元するには対象の CLI と tmux が必要です。Host 設定は `node bin/nt9.mjs config` で開きます。フォーカスを確実に特定できる端末だけを記録するため、一部のウインドウや背後のタブには移動できないことがあります。[履歴の詳細][recall]

## 2 種類の言語設定

- **表示言語**はスマートフォンのブラウザーに保存されます。ペア設定、初期設定、または **設定 → 詳細設定 → 一般**で 1 ページ 3 言語から選べます。既定は英語です。
- **定型文の言語**は **設定 → 詳細設定 → キー → 6つの定型文**で選び、Host に別途保存されます。既定は英語です。並びは修正とテスト、進捗、了解、同意、再確認、続行。タップで入力、500 ms 長押しで Return も送信します。下書きを確認できない場合は全文を再入力します。表示と入力の言語が異なる場合はコードが付きます。設定内で定型文をタップすると Mac で編集でき、空欄で保存すると既定に戻ります。[言語の詳細][i18n]

両方の設定で同じ 11 言語を選べます。

## 音声入力とマイクの設定

Mac のマイクを使うには Host 設定の `dictate` を編集します。Doubao の `dual` は `rightalt+space` と `rightcmd` を使います。Mac にはほかに `toggle`（1 つのショートカット）、`startstop`（2 つ）、`hold`（押している間だけ）が使えます。画面の通知はショートカットの送出を示します。録音は Mac アプリで確認してください。

オプションの**電話のマイク**には録音と WebCodecs Opus に対応したブラウザーが必要です。リアルタイム入力には Mac に libopus、BlackHole 2ch、`dual` モードの Doubao が必要です。Doubao の入力だけを BlackHole 2ch に変更し、システムの既定入出力は維持します。**設定 → テスト**でマイクを許可し、5 秒のレベルテスト後、音声設定で **電話**を選びます。音声入力キーで開始・停止、長押しなら離したときに停止します。ページは表示したままにします。連続して使えるのは約 149 秒です。戻すときは **Mac** を選び、Doubao を自動検出に戻します。[音声設定と検証][mic]

<a id="screenshots"></a>

## 画面例

1. [実際の英語版エージェント画面。模擬 Mac に接続し、サンプルのセッションを表示しています。](docs/screenshots/03-agent.png)
2. [移動可能なデスクトップと戻るボタン。](docs/screenshots/05-workspace.png)
3. [2 種類のアプリと 6 つの定型文。](docs/screenshots/06-magic.png)
4. [トラックパッドと切り替わる側面キー](docs/screenshots/07-input.png)
5. [四隅に操作ボタンがある音声入力パッド](docs/screenshots/09-dictate.png)
6. [設定一覧とマイクのテスト。](docs/screenshots/10-settings.png)

## テストと制約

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

[画面撮影スクリプト](docs/capture-screenshots.mjs)はリポジトリ内のクライアントとテスト用の代替実装を使います。[文書の検査](docs/verify-readmes.mjs)はオフラインで実行できます。上のクイックスタートは実際の Mac 向けです。`npm run test:host` と `npm run test:live` は前面のデスクトップに影響するため、実機検証を行うときだけ実行します。[旧技術ガイド（簡体字中国語）][history]

## 謝辞とライセンス

同梱の WebSocket サーバーを提供する [ws][ws] の開発者（[MIT ライセンス][ws-license]）と、ブラウザーテスト用の [Playwright][playwright]（Apache-2.0、開発用）に感謝します。NT9 は Node.js と macOS のシステムフレームワークを使います。Android Platform-Tools、tmux、エージェント CLI、Doubao、libopus、BlackHole は別途導入するオプションのツールまたは連携先です。[再利用の記録][reuse]

NT9 のリポジトリにはプロジェクト全体のライセンスファイルがありません。同梱コードには上流の表記が保持されています。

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
