# Virtual NT9 R4

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)

使っていないスマートフォンを、Mac を操作する 5 キーの入力パネルにします。横画面のウェブページからエージェントのセッションやデスクトップに戻り、アプリを開き、ポインターや音声入力を操作できます。各操作は Mac 上のローカル Host が実行します。

[クイックスタート](#quick-start) · [R4 のソースと検証][r4]

![実際の英語版エージェント画面。模擬 Mac に接続し、サンプルのセッションを表示しています。](docs/screenshots/03-agent.png)

*実際の英語版エージェント画面。模擬 Mac に接続し、サンプルのセッションを表示しています。*

[画面例](#screenshots)は Playwright Chromium を使い、ループバック接続で 844×390 CSS ピクセルの画面を撮影したものです。USB-C はこの接続に対する画面上の表示で、模擬環境では Wi-Fi が無効です。実機、システムへの入力、実際のマイクは使用していません。

<a id="quick-start"></a>

## Mac Host のインストール

Apple Silicon 搭載の Mac、Node.js 22+、Xcode コマンドラインツールが必要です。R4 の検証記録は Mac M4 が対象で、Windows、Linux、Intel Mac の Host は未検証です。非公開リポジトリからソースを取得します。すでに作業コピーがあれば、ターミナルでそのディレクトリを開いてください。初回起動でネイティブヘルパーをコンパイルします。基本のキーパッドの実行に npm パッケージは不要です。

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

Mac に Android Platform-Tools を入れます。Android の USB デバッグを有効にし、データ通信対応のケーブルをつないで、端末でこの Mac を許可します。一方のターミナルで NT9 を起動し、もう一方で `adb reverse` を実行します。Android の Chrome で `http://localhost:9909/` を開きます。ケーブルをつなぎ直したときは、必要に応じて転送を設定し直します。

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
| **エージェント** | タップで各列を表示。列の上段をタップすると次の最近使った端末に戻り、1.6 秒以内に続けてタップすると履歴をたどります。プロジェクト名で直接移動できます。上段を 500 ms 押して離すか **すべて**を開くと、場所の一覧と新規・復元の操作が表示されます。別枠の GUI ボタンで対応するデスクトップアプリを開きます。 |
| **ワークスペース** | タップして移動先のデスクトップを選びます。キーを 250 ms 以内に 2 回タップすると直前の場所に戻ります。デスクトップ 9 がなければ 9 番は**戻る**です。直接移動のショートカットがない場合は、利用できれば左右移動を使います。設定は **キーボード → キーボードショートカット → Mission Control** にあります。 |
| **マジックキー** | タップで**ブラウザ**、**エディタ**、6 つの定型文を表示します。アプリの切り替えが確認されると、トラックパッドと 6 個の操作が開きます。ブラウザでは戻る、進む、再読み込み、アドレス欄、新規タブ、タブを閉じる操作ができ、対応する長押しはタブ切り替え、強制再読み込み、URL コピー、新規ウインドウ、タブの再表示です。エディタでは取り消し、全選択、コピー、ペースト、改行、保存ができます。 |
| **バックスペース** | タップで 1 文字削除し、単語、文、行、入力欄を消せるクイック削除を 10 秒間表示します。項目を使うとタイマーが延長されます。500 ms 押すとトラックパッドに入るか抜けます。キーを横になぞると文字または単語単位、縦になぞると行単位で移動します。削除範囲は前面アプリによります。 |
| **音声入力** | Doubao の `dual` では短く押すと開始・停止が切り替わり、500 ms 押すと押している間だけ入力できます。離すと終了します。初期状態ではショートカット未設定です。Mac の音声入力アプリに合わせて設定します。 |

トラックパッドを指でなぞると移動、タップやダブルタップでクリックできます。約 350 ms 押してから動かすか、2 回目のタップを押し続けてドラッグします。2 本指タップで右クリック、2 本指スライドでスクロールできます。ツールバーは取り消し、右クリック、ペースト、コピーで、クイック削除中は一時的に切り替わります。

**エージェントの設定。** 既定の固定列は Claude Code、Codex、Pi で、4 列目は切り替え可能です。セッションを開始・復元するには対象の CLI と tmux が必要です。Host 設定は `node bin/nt9.mjs config` で開きます。フォーカスを確実に特定できる端末だけを記録するため、一部のウインドウや背後のタブには移動できないことがあります。[履歴の詳細][recall]

## 2 種類の言語設定

- **表示言語**はスマートフォンのブラウザーに保存されます。ペア設定、初期設定、または **設定 → 詳細設定 → 一般**で 1 ページ 3 言語から選べます。既定は英語です。
- **定型文の言語**は **設定 → 詳細設定 → キー → 6つの定型文**で選び、Host に別途保存されます。既定は英語です。並びは修正とテスト、進捗、了解、同意、再確認、続行。Mac のカーソル位置にそのまま入力し、改行や送信はしません。表示と入力の言語が異なる場合はコードが付きます。設定内で定型文をタップすると Mac で編集でき、空欄で保存すると既定に戻ります。[言語の詳細][i18n]

両方の設定で同じ 11 言語を選べます。

## 音声入力とマイクの設定

Mac のマイクを使うには Host 設定の `dictate` を編集します。Doubao の `dual` は `rightalt+space` と `rightcmd` を使います。Mac にはほかに `toggle`（1 つのショートカット）、`startstop`（2 つ）、`hold`（押している間だけ）が使えます。画面の通知はショートカットの送出を示します。録音は Mac アプリで確認してください。

オプションの**電話のマイク**には録音と WebCodecs Opus に対応したブラウザーが必要です。リアルタイム入力には Mac に libopus、BlackHole 2ch、`dual` モードの Doubao が必要です。Doubao の入力だけを BlackHole 2ch に変更し、システムの既定入出力は維持します。**設定 → テスト**でマイクを許可し、5 秒のレベルテスト後、音声設定で **電話**を選びます。音声入力キーで開始・停止、長押しなら離したときに停止します。ページは表示したままにします。連続して使えるのは約 149 秒です。戻すときは **Mac** を選び、Doubao を自動検出に戻します。[音声設定と検証][mic]

<a id="screenshots"></a>

## 画面例

<details>
<summary>英語版の操作例を開く</summary>

![コード欄が空のペア設定画面。](docs/screenshots/01-pairing.png)

*コード欄が空のペア設定画面。*

![マイク、表示言語、テーマを選べる初期設定。](docs/screenshots/02-setup.png)

*マイク、表示言語、テーマを選べる初期設定。*

![サンプルの Codex 列の全場所。](docs/screenshots/04-agent-places.png)

*サンプルの Codex 列の全場所。*

![移動可能なデスクトップと戻るボタン。](docs/screenshots/05-workspace.png)

*移動可能なデスクトップと戻るボタン。*

![2 種類のアプリと 6 つの定型文。](docs/screenshots/06-magic.png)

*2 種類のアプリと 6 つの定型文。*

![削除キーの模擬操作後に出るクイック削除。](docs/screenshots/07-quick-delete.png)

*削除キーの模擬操作後に出るクイック削除。*

![トラックパッドと 4 個の操作。](docs/screenshots/08-trackpad.png)

*トラックパッドと 4 個の操作。*

![開始ショートカットの模擬通知。](docs/screenshots/09-dictate.png)

*開始ショートカットの模擬通知。*

![設定一覧とマイクのテスト。](docs/screenshots/10-settings.png)

*設定一覧とマイクのテスト。*

![ループバック環境の接続設定。](docs/screenshots/11-connections.png)

*ループバック環境の接続設定。*

![一般設定の表示言語。](docs/screenshots/12-interface-language.png)

*一般設定の表示言語。*

![表示は英語のまま、定型文はフランス語。](docs/screenshots/13-phrase-language.png)

*表示は英語のまま、定型文はフランス語。*

</details>

## テストと制約

[R4 の記録][r4]には隔離した Chromium と WebKit のテスト、Xiaomi 8 での USB ページ表示、合成音声の検証と、旧 CLI テストが現行の 8 枠を 9 枠と想定している問題が記載されています。iPhone の受け入れ確認、9 言語の翻訳案、実際の音声、接続復旧は引き続き検証が必要です。スリープ抑止はブラウザーと OS に依存します。5 キーにロック操作はありません。端末は限定された操作を送り、音声を有効にした場合は別経路で送ります。ペア設定の秘密鍵はブラウザーに残り、Host は公開鍵を保存します。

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
