# Virtual NT9 R6.5

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · **Português** · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · Entrada / Personalizar 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

Transforme um celular que está parado em um controle de cinco teclas para Mac. Na página em modo paisagem, você pode voltar a sessões de agentes ou a áreas de trabalho, abrir apps, mover o ponteiro e controlar o ditado. O Host local no Mac executa as ações.

**Testado em** · ARM64 (macOS) · Intel x64 (Linux)

[Início rápido](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="Tela real de agentes em inglês, conectada a um Mac simulado com sessões de exemplo."> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="Áreas de trabalho acessíveis e a célula Voltar."> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="Tecla mágica com dois apps e seis frases."> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="Trackpad com teclas laterais"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="Ditado com quatro controles nos cantos"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="Visão geral dos ajustes e acesso ao teste do microfone."></pre>

[↔ Deslize para os lados · Baixar galeria](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · As [capturas](#screenshots) foram feitas no Playwright Chromium em loopback, com 844×390 pixels CSS. USB-C é o nome exibido pela página para essa conexão. O Wi-Fi está desabilitado na simulação. A captura não usou celular físico, entrada do sistema nem microfone real.

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## Instalar o Host no Mac

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

Se faltarem as ferramentas de linha de comando, execute primeiro `xcode-select --install`.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

No macOS, abra **Ajustes do Sistema → Privacidade e Segurança → Acessibilidade**, permita o terminal que inicia o NT9 e reinicie o Host depois da alteração. Use `doctor` para conferir as permissões e as áreas de trabalho acessíveis. Comece com `--dry-run` para experimentar o controle sem executar ações no Mac. Mantenha o terminal do Host aberto.

## Conectar o celular

### Android por USB-C

Instale o Android Platform-Tools no Mac. Ative a depuração USB no Android, conecte um cabo de dados e autorize o Mac no celular. Inicie o NT9 em um terminal e execute `adb reverse` em outro. No Chrome para Android, abra `http://localhost:9909/r6/`. Ao reconectar o cabo, restaure o encaminhamento se necessário.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi por HTTPS

Use a mesma rede local confiável. No iPhone, use Safari, e no Android, Chrome. Troque o IP de exemplo pelo IPv4 privado do Mac. Se o Wi-Fi usar `en0`, consulte-o com `ipconfig getifaddr en0`. Transfira apenas `.nt9/tls/nt9-ca.crt` para o celular. No Android, instale como certificado de CA. No iPhone, instale o perfil em **Ajustes → Geral → VPN e Gerenciamento de Dispositivo** e ative a confiança total em **Geral → Sobre → Certificados Confiáveis**. Abra o endereço HTTPS exibido pelo NT9. Se o IP mudar, gere outro certificado e emparelhe pelo novo endereço.

O comando gera o certificado com o OpenSSL do macOS e mantém o acesso USB com `--usb`.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth de baixa energia

Acrescente `--ble` ao comando de início e permita o Bluetooth no Mac se aparecer um aviso. Primeiro carregue e emparelhe a página real por USB ou HTTPS. Num navegador compatível com Web Bluetooth, como Chrome no Android, abra **Ajustes → Conexão → Bluetooth**, selecione NT9 e confirme a solicitação do sistema, se houver. Se não aparecer, confira `bluetooth` em `status`. BLE leva os controles e o áudio opcional. A página é carregada por USB ou HTTPS e a cópia USB em cache pode abrir offline. Se o USB cair, o controle pode passar para um dispositivo BLE já autorizado, quando disponível. O Safari no iPhone usa HTTPS. [Detalhes de conexão][connections]

## Emparelhar e começar

1. Abra o link do QR correspondente à conexão ou digite o código de 8 caracteres no celular. Use `p` no terminal do Host para gerar um novo código. Ele só funciona uma vez e expira em 120 segundos.
2. Compare os seis dígitos que aparecem no celular e no Mac. Digite `y` no terminal do Host se coincidirem, ou `n` para recusar. Depois selecione a conexão, o microfone, o tema e o idioma da interface e toque em **Começar**. No primeiro teste, deixe o **Microfone do Mac** selecionado.
3. Reabra o mesmo endereço no mesmo navegador para reconectar. USB e HTTPS são origens distintas e podem ter registros separados. Só uma página pode controlar o Host por vez. Pare a simulação antes de iniciar de novo com o comando escolhido sem `--dry-run`. Use um documento de teste.

No terminal, `s` mostra o estado e `q` encerra o serviço. Para trocar de celular, liste os dispositivos e substitua `DEVICE_ID` por cada ID antigo. `r` no terminal do Host revoga todos. Para remover o NT9, pare o serviço e remova a pasta de estado quando não precisar dela, a CA do celular e a permissão de Acessibilidade do terminal, se concedida apenas para o NT9.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## Usar as cinco teclas

| Tecla | Gesto e efeito |
| --- | --- |
| **Agente** | Deslize a linha na horizontal. Desktop ativa o aplicativo, Next alterna os terminais e Restore no fim da linha restaura uma sessão. |
| **Espaço** | Toque e escolha uma área de trabalho acessível. Toque duas vezes em até 250 ms para voltar. A célula 9 é **Voltar** se não houver área 9. Sem atalhos diretos, use os controles de esquerda e direita quando disponíveis. Ative o acesso direto em **Teclado → Atalhos de Teclado → Mission Control**. |
| **Tecla mágica** | Exibe **Navegador**, **Editor** e seis frases. Quando o app é ativado, aparece seu trackpad com seis controles. No navegador, toque para voltar, avançar, recarregar, focar a barra de endereços, abrir ou fechar aba. Segure os controles correspondentes para trocar de aba, recarregar à força, copiar a URL, abrir uma janela ou reabrir uma aba. No editor, há desfazer, selecionar tudo, copiar, colar, quebra de linha e salvar. |
| **Entrada** | Um toque abre o trackpad e dois em 300 ms abrem o teclado. ⇄ alterna as telas. No trackpad, Voltar sai e segurar por 600 ms envia Esc. |
| **Ditado** | No modo `dual` do Doubao, um toque curto alterna início e fim. Segure por 500 ms para falar enquanto mantém a tecla pressionada e solte para parar. Nenhum atalho vem configurado. Ajuste-o para o app de ditado do Mac. Desfazer · ⌥⌫ · Retrocesso · Quebra |

**Trackpad** ↓ Voltar → Meio → Clique dir. → Esquerdo → Ditado

Segure o botão esquerdo e arraste com outro dedo. Role com dois dedos. Segurar por 450 ms também inicia o arraste.

**Tecla mágica 2/2** · Deslize para a esquerda ou toque no título. Atribua apps, atalhos ou frases a nove espaços em **Ajustes → Tecla mágica → Personalizar · 3×3**

**Configurar agentes.** Claude Code, Codex e Pi são fixados por padrão e a quarta coluna pode mudar. Instale as CLIs desejadas e o tmux para iniciar e retomar sessões. Use `node bin/nt9.mjs config` para editar a configuração do Host. O NT9 só registra posições de terminal cujo foco pode confirmar. Algumas janelas ou abas em segundo plano podem ficar inacessíveis. [Detalhes do histórico][recall]

## Definir os dois idiomas

- **Interface** segue a escolha do NT9 salva no navegador do celular. Escolha no emparelhamento, na configuração inicial ou em **Ajustes → Avançado → Geral**, com três idiomas por página. O padrão é inglês.
- **Frases** tem uma escolha separada no Host em **Ajustes → Avançado → Teclas → Seis frases**. O padrão também é inglês. Em ordem, as teclas significam Corrigir e testar, Progresso, Recebido, De acordo, Revisar e Continuar. Um toque digita a frase. Segurar por 500 ms acrescenta Enter. Se o rascunho não puder ser confirmado, a frase inteira será digitada de novo. Um código marca a diferença em relação ao idioma da interface. Toque numa frase dentro dos ajustes para editar no Mac. Salve em branco para restaurar o padrão. [Detalhes de idiomas][i18n]

Os dois seletores oferecem os mesmos 11 idiomas.

## Configurar ditado e áudio

Para o microfone do Mac, configure `dictate` no Host. O modo `dual` do Doubao usa `rightalt+space` e `rightcmd`. Os outros modos no Mac são `toggle` (um atalho), `startstop` (dois) e `hold` (falar só enquanto mantém a tecla). A confirmação indica que o atalho foi despachado. Confira a gravação no app do Mac.

O **microfone do telefone**, opcional, requer captura de microfone e WebCodecs Opus no navegador. No Mac, o ditado ao vivo requer libopus, BlackHole 2ch e Doubao em `dual`. Selecione BlackHole 2ch no Doubao e mantenha a entrada e a saída padrão do sistema. Em **Ajustes → Testar**, permita o microfone, faça o teste de nível de 5 segundos e selecione **Telefone** em Som. Toque em Ditado para iniciar e parar, ou segure e solte. Mantenha a página visível. Cada sessão dura até cerca de 149 segundos. Para voltar, selecione **Mac** e restaure a detecção automática no Doubao. [Configuração e verificação de áudio][mic]

<a id="screenshots"></a>

## Capturas de tela

1. [Tela real de agentes em inglês, conectada a um Mac simulado com sessões de exemplo.](docs/screenshots/03-agent.png)
2. [Áreas de trabalho acessíveis e a célula Voltar.](docs/screenshots/05-workspace.png)
3. [Tecla mágica com dois apps e seis frases.](docs/screenshots/06-magic.png)
4. [Trackpad com teclas laterais](docs/screenshots/07-input.png)
5. [Ditado com quatro controles nos cantos](docs/screenshots/09-dictate.png)
6. [Visão geral dos ajustes e acesso ao teste do microfone.](docs/screenshots/10-settings.png)

## Testes e limites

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

O [script de captura](docs/capture-screenshots.mjs) usa a página e os simuladores de teste do repositório. A [verificação da documentação](docs/verify-readmes.mjs) roda offline. Os comandos de início rápido valem para um Mac real. `npm run test:host` e `npm run test:live` podem afetar a área em primeiro plano. Execute-os quando for testar de propósito no Mac. [Guia técnico histórico em chinês][history]

## Créditos e licenças

Agradecimentos aos mantenedores de [ws][ws] pelo servidor WebSocket incluído ([licença MIT][ws-license]) e ao [Playwright][playwright] pelos testes de navegador (Apache-2.0, apenas no desenvolvimento). O NT9 usa Node.js e os frameworks de sistema do macOS. Android Platform-Tools, tmux, CLIs de agentes, Doubao, libopus e BlackHole são ferramentas ou integrações opcionais separadas. [Notas de reutilização][reuse]

O repositório NT9 não contém um arquivo de licença geral. O código incluído mantém os avisos dos projetos de origem.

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
