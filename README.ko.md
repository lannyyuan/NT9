# Virtual NT9 R6.5

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · **한국어** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · 입력 / 사용자 지정 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

쓰지 않는 휴대폰을 Mac용 다섯 키 컨트롤러로 바꿉니다. 가로 화면의 웹 키패드로 에이전트 세션과 데스크톱으로 돌아가고, 앱을 열고, 포인터와 받아쓰기를 조작할 수 있습니다. 작업은 Mac에서 실행되는 로컬 Host가 처리합니다.

**테스트 완료** · ARM64 (macOS) · Intel x64 (Linux)

[빠른 시작](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="모의 Mac에 연결해 예시 세션을 표시한 실제 영문 에이전트 화면."> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="이동 가능한 데스크톱과 뒤로 칸."> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="앱 두 개와 문구 여섯 개가 있는 매직 키."> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="전체 트랙패드와 측면 키"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="모서리 버튼 네 개가 있는 받아쓰기 패드"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="설정 개요와 마이크 테스트 입구."></pre>

[↔ 좌우로 밀기 · 갤러리 다운로드](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · [스크린샷](#screenshots)은 Playwright Chromium에서 루프백으로 연결해 844×390 CSS 픽셀로 캡처했습니다. USB-C는 이 연결에 표시되는 이름이며, 모의 환경에서 Wi-Fi는 비활성 상태입니다. 실제 휴대폰, 시스템 입력, 마이크는 사용하지 않았습니다.

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## Mac Host 설치

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

명령줄 도구가 없으면 먼저 `xcode-select --install`을 실행합니다.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

macOS **시스템 설정 → 개인정보 보호 및 보안 → 손쉬운 사용**에서 NT9를 시작할 터미널을 허용한 뒤 Host를 다시 시작합니다. `doctor`로 권한과 사용 가능한 데스크톱을 확인합니다. 먼저 `--dry-run`으로 시작하면 Mac에 실제 동작을 적용하지 않고 조작을 연습할 수 있습니다. Host 터미널은 열어 둡니다.

## 휴대폰 연결

### Android USB-C

Mac에 Android Platform-Tools를 설치합니다. Android에서 USB 디버깅을 켜고 데이터 케이블을 연결한 뒤 휴대폰에서 이 Mac을 승인합니다. 한 터미널에서 NT9를 시작하고 다른 터미널에서 `adb reverse`를 실행합니다. Android Chrome에서 `http://localhost:9909/r6/`을 엽니다. 케이블을 다시 연결한 뒤 필요하면 포워딩을 다시 설정합니다.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi HTTPS

신뢰하는 동일한 LAN에 접속합니다. iPhone에서는 Safari, Android에서는 Chrome을 사용합니다. 예시 IP를 Mac의 사설 IPv4로 바꿉니다. Wi-Fi가 `en0`이면 `ipconfig getifaddr en0`으로 확인할 수 있습니다. 휴대폰에는 `.nt9/tls/nt9-ca.crt`만 옮깁니다. Android에서는 CA 인증서로 설치합니다. iPhone은 **설정 → 일반 → VPN 및 기기 관리**에서 프로파일을 설치한 뒤 **일반 → 정보 → 인증서 신뢰 설정**에서 완전 신뢰를 켭니다. NT9가 출력한 HTTPS 주소를 엽니다. IP가 바뀌면 인증서를 다시 만들고 새 주소에서 페어링합니다.

명령은 macOS의 OpenSSL로 인증서를 만들고 `--usb`로 USB 진입점도 엽니다.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### 블루투스 저전력

Host 시작 명령에 `--ble`을 추가하고 Mac에서 Bluetooth 권한을 요청하면 허용합니다. 먼저 USB 또는 HTTPS로 실제 페이지를 열어 페어링합니다. Android Chrome처럼 Web Bluetooth를 지원하는 브라우저에서 **설정 → 연결 → Bluetooth**로 이동해 NT9를 선택하고 시스템에서 요청하면 승인합니다. 검색이 안 되면 `status`의 `bluetooth`를 확인합니다. BLE는 제어와 선택적 오디오를 전송합니다. 웹페이지는 USB 또는 HTTPS로 불러오며, USB 페이지가 캐시되면 오프라인으로 열 수 있습니다. USB 연결이 끊기면 조건에 따라 이전에 승인한 BLE 기기로 전환할 수 있습니다. iPhone Safari에서는 HTTPS를 사용합니다. [연결 세부 정보][connections]

## 페어링과 첫 설정

1. 연결 방식에 맞는 QR 링크를 열거나 휴대폰에 8자 페어링 코드를 입력합니다. Host 터미널에서 `p`를 입력하면 새 코드를 받습니다. 코드는 1회용이고 120초 후 만료됩니다.
2. 휴대폰과 Mac에 표시된 6자리 숫자를 비교합니다. 같으면 Host 터미널에 `y`, 다르면 `n`을 입력합니다. 페어링 뒤 연결, 마이크, 테마, 표시 언어를 고르고 **시작**을 누릅니다. 처음에는 **Mac 마이크**를 그대로 둡니다.
3. 같은 브라우저 주소에서 다시 연결합니다. USB와 HTTPS는 출처가 달라 별개로 등록될 수 있습니다. 한 번에 휴대폰 페이지 하나만 제어할 수 있습니다. 먼저 모의 실행을 중지한 뒤 `--dry-run`을 빼고 재시작하여 임시 문서에서 시험합니다.

터미널의 `s`는 상태, `q`는 종료입니다. 휴대폰 교체 시 목록을 확인한 뒤 아래 `DEVICE_ID`에 기존 등록 ID를 각각 넣어 취소합니다. Host 터미널의 `r`은 전체 등록을 취소합니다. 제거하려면 NT9를 중지하고 필요 없어진 로컬 상태 폴더와 휴대폰의 CA를 삭제합니다. 터미널 권한을 NT9 전용으로 부여했다면 함께 해제할 수 있습니다.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## 다섯 키 사용법

| 키 | 제스처와 동작 |
| --- | --- |
| **에이전트** | 행을 좌우로 밀어 터미널을 찾습니다. Desktop으로 앱을 열고 Next로 터미널을 전환하며 행 끝의 Restore로 세션을 복원합니다. |
| **작업 공간** | 누른 뒤 이동 가능한 데스크톱을 고릅니다. 이 키를 250 ms 이내에 두 번 누르면 돌아갑니다. 데스크톱 9가 없으면 9번 칸은 **뒤로**입니다. 직접 이동 단축키가 없을 때는 가능한 경우 좌우 이동을 사용합니다. **키보드 → 키보드 단축키 → Mission Control**에서 직접 이동을 켭니다. |
| **매직 키** | 누르면 **브라우저**, **편집기**, 문구 여섯 개를 표시합니다. 앱 전환이 확인되면 트랙패드와 도구 여섯 개가 나타납니다. 브라우저 버튼을 짧게 누르면 뒤로, 앞으로, 새로고침, 주소창, 새 탭, 탭 닫기가 실행됩니다. 대응하는 길게 누르기는 탭 전환, 강력 새로고침, URL 복사, 새 창, 닫은 탭 복원입니다. 편집기에서는 실행 취소, 전체 선택, 복사, 붙여넣기, 줄바꿈, 저장이 가능합니다. |
| **입력** | 한 번 누르면 트랙패드, 300 ms 안에 두 번 누르면 키보드가 열립니다. ⇄ 로 전환합니다. 패드에서 뒤로 키를 누르면 종료하고 600 ms 누르면 Esc를 보냅니다. |
| **받아쓰기** | Doubao의 `dual`에서 짧게 누르면 켜고 끄며, 500 ms 누르면 누르는 동안 받아씁니다. 길게 누른 키를 떼면 종료합니다. 기본 단축키는 비어 있어 Mac 앱의 설정에 맞춰 지정합니다. 실행 취소 · ⌥⌫ · 백스페이스 · 줄바꿈 |

**트랙패드** ↓ 뒤로 → 가운데 → 우클릭 → 왼쪽 → 받아쓰기

왼쪽 버튼을 누른 채 다른 손가락으로 드래그하세요. 두 손가락으로 스크롤하고 450 ms 길게 눌러도 드래그할 수 있습니다.

**매직 키 2/2** · 왼쪽으로 밀거나 제목을 누르면 두 번째 페이지가 열립니다. 앱, 단축키, 문구를 아홉 칸에 지정하세요. 설정 경로는 **설정 → 매직 키 → 사용자 지정 · 3×3**

**에이전트 설정.** 기본 고정 열은 Claude Code, Codex, Pi이며 네 번째 열은 변경할 수 있습니다. 실행과 복원에는 해당 CLI와 tmux가 필요합니다. `node bin/nt9.mjs config`로 Host 설정을 편집합니다. NT9는 포커스를 확실히 식별한 터미널 위치만 기록하므로 일부 창이나 백그라운드 탭으로 바로 이동하지 못할 수 있습니다. [기록 세부 정보][recall]

## 두 언어 따로 설정하기

- **화면 언어**는 휴대폰 브라우저에 저장한 NT9 선택을 따릅니다. 페어링 또는 초기 설정 화면, 혹은 **설정 → 고급 설정 → 일반**에서 한 페이지에 세 언어씩 선택할 수 있습니다. 기본값은 영어입니다.
- **문구 언어**는 **설정 → 고급 설정 → 키 → 문구 여섯 개**에서 정하고 Host에 따로 저장합니다. 기본값은 영어입니다. 순서는 수정·테스트, 진행 상황, 확인, 동의, 재확인, 계속입니다. 짧게 누르면 문구만 입력하고 500 ms 누르면 Return도 보냅니다. 초안을 확인할 수 없으면 문구 전체를 다시 입력합니다. 화면 언어와 다르면 모서리에 실제 입력 언어 코드가 보입니다. 설정에서 문구를 누르면 Mac에서 편집할 수 있으며, 비워서 저장하면 기본값으로 돌아갑니다. [언어 세부 정보][i18n]

두 설정에서 같은 11개 언어를 각각 고를 수 있습니다.

## 받아쓰기와 오디오 설정

Mac 마이크를 쓰려면 Host 설정의 `dictate`를 편집합니다. Doubao의 `dual`은 `rightalt+space`와 `rightcmd`를 사용합니다. 다른 Mac 모드는 `toggle`(단축키 하나), `startstop`(둘), `hold`(누르는 동안만)입니다. 화면 응답은 단축키를 보냈음을 뜻합니다. 녹음 여부는 Mac 앱에서 확인합니다.

선택 기능인 **휴대폰 마이크**를 쓰려면 마이크 캡처와 WebCodecs Opus를 지원해야 합니다. Mac에서 실제 받아쓰기를 하려면 libopus, BlackHole 2ch, `dual` 모드의 Doubao가 필요합니다. Doubao에서만 BlackHole 2ch 입력을 선택하고 시스템 기본 입력·출력은 유지합니다. **설정 → 테스트**에서 마이크 접근을 허용하고 5초간 입력 레벨을 테스트한 뒤 소리 설정에서 **휴대폰**을 선택합니다. 받아쓰기 키를 눌러 시작·정지하거나, 길게 눌렀다가 떼어 종료합니다. 페이지를 전면에 둡니다. 한 번에 약 149초까지 사용할 수 있습니다. 돌아갈 때는 **Mac**을 고르고 Doubao 입력을 자동 감지로 복원합니다. [오디오 설정과 검증][mic]

<a id="screenshots"></a>

## 스크린샷

1. [모의 Mac에 연결해 예시 세션을 표시한 실제 영문 에이전트 화면.](docs/screenshots/03-agent.png)
2. [이동 가능한 데스크톱과 뒤로 칸.](docs/screenshots/05-workspace.png)
3. [앱 두 개와 문구 여섯 개가 있는 매직 키.](docs/screenshots/06-magic.png)
4. [전체 트랙패드와 측면 키](docs/screenshots/07-input.png)
5. [모서리 버튼 네 개가 있는 받아쓰기 패드](docs/screenshots/09-dictate.png)
6. [설정 개요와 마이크 테스트 입구.](docs/screenshots/10-settings.png)

## 테스트와 한계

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

[스크린샷 스크립트](docs/capture-screenshots.mjs)는 저장소의 클라이언트와 테스트 대역을 씁니다. [문서 검사](docs/verify-readmes.mjs)는 오프라인으로 실행됩니다. 앞의 빠른 시작 명령은 실제 Mac용입니다. `npm run test:host`와 `npm run test:live`는 전면 데스크톱에 영향을 줄 수 있어 Mac을 직접 시험할 때만 실행합니다. [이전 기술 가이드(중국어 간체)][history]

## 감사 및 라이선스

내장 WebSocket 서버를 제공한 [ws][ws] 개발자([MIT 라이선스][ws-license])와 브라우저 테스트용 [Playwright][playwright] (Apache-2.0, 개발 전용)에 감사합니다. NT9는 Node.js와 macOS 시스템 프레임워크를 사용합니다. Android Platform-Tools, tmux, 에이전트 CLI, Doubao, libopus, BlackHole은 별도 선택 도구 또는 연동 구성입니다. [재사용 기록][reuse]

NT9 저장소에는 프로젝트 전체 라이선스 파일이 없습니다. 내장 코드의 업스트림 고지는 보존됩니다.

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
