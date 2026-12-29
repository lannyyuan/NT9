# Virtual NT9 R6.5

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español** · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · Entrada / Personalizar 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

Convierte un teléfono que ya no usas en un mando de cinco teclas para Mac. Desde la página web en horizontal puedes volver a sesiones de agentes y escritorios, abrir aplicaciones, mover el puntero y controlar el dictado. El Host local del Mac ejecuta las acciones.

**Probado en** · ARM64 (macOS) · Intel x64 (Linux)

[Inicio rápido](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="Vista real de agentes en inglés, conectada a un Mac simulado con sesiones de ejemplo."> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="Escritorios accesibles y celda Volver."> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="Tecla mágica con dos apps y seis frases."> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="Panel táctil con teclas laterales"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="Dictado con cuatro controles en las esquinas"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="Vista general de ajustes y acceso a la prueba del micrófono."></pre>

[↔ Desliza horizontalmente · Descargar galería](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · Las [capturas](#screenshots) se tomaron con Playwright Chromium a 844×390 píxeles CSS en bucle local. USB-C es el nombre que muestra la página para esa conexión. La simulación tiene Wi-Fi deshabilitado y no usa un teléfono físico, entradas del sistema ni un micrófono real.

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## Instalar el Host de Mac

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

Si te faltan las herramientas de línea de comandos, ejecuta primero `xcode-select --install`.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

En macOS, permite el terminal que inicia NT9 en **Ajustes del Sistema → Privacidad y seguridad → Accesibilidad** y reinicia el Host. Con `doctor` puedes comprobar permisos y escritorios disponibles. Arranca primero con `--dry-run` para probar el mando sin ejecutar acciones en el Mac. Deja abierto el terminal del Host.

## Conectar el teléfono

### Android por USB-C

Instala Android Platform-Tools en el Mac. Activa la depuración USB en Android, conecta un cable de datos y autoriza este Mac en el teléfono. Inicia NT9 en un terminal y ejecuta `adb reverse` en otro. En Chrome para Android abre `http://localhost:9909/r6/`. Si vuelves a conectar el cable, restablece el reenvío cuando haga falta.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi por HTTPS

Usa la misma LAN de confianza. En iPhone, usa Safari, y en Android, Chrome. Sustituye la IP de ejemplo por la IPv4 privada del Mac. Si el Wi-Fi usa `en0`, puedes consultarla con `ipconfig getifaddr en0`. Transfiere solo `.nt9/tls/nt9-ca.crt` al teléfono. En Android instálalo como certificado CA. En iPhone instala el perfil en **Ajustes → General → VPN y gestión de dispositivos** y activa la confianza total en **General → Información → Ajustes de confianza de certificados**. Abre la dirección HTTPS que indica NT9. Si cambia la IP, vuelve a generar el certificado y enlaza en la nueva dirección.

El comando crea el certificado con OpenSSL de macOS y conserva el acceso USB con `--usb`.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth de bajo consumo

Añade `--ble` al comando de arranque y autoriza Bluetooth en el Mac si lo solicita. Primero carga y enlaza la página real por USB o HTTPS. En un navegador compatible con Web Bluetooth, como Chrome para Android, abre **Ajustes → Conexión → Bluetooth**, elige NT9 y acepta las solicitudes del sistema. Si no aparece, mira el campo `bluetooth` de `status`. BLE transporta controles y audio opcional. La página se carga por USB o HTTPS y la copia USB en caché se abre sin conexión. Al perder USB, el control puede pasar a un dispositivo BLE previamente autorizado si está disponible. Safari en iPhone usa HTTPS. [Detalles de conexión][connections]

## Enlazar y empezar

1. Abre el enlace QR correspondiente a tu conexión o escribe el código de 8 caracteres en el teléfono. Pulsa `p` en el terminal del Host para generar otro. El código es de un solo uso y caduca a los 120 segundos.
2. Compara los seis dígitos que aparecen en el teléfono y en el Mac. Escribe `y` en el terminal si coinciden o `n` para rechazar. Elige la conexión, el micrófono, el tema y el idioma de la interfaz, y pulsa **Empezar**. En la primera prueba, deja el **Micrófono del Mac**.
3. Vuelve a abrir la misma dirección en el mismo navegador. USB y HTTPS son orígenes distintos y pueden tener registros separados. Solo una página puede controlar el Host a la vez. Detén la simulación antes de volver a ejecutar el comando elegido sin `--dry-run`. Prueba en un documento provisional.

En el terminal, `s` muestra el estado y `q` detiene el Host. Para retirar un teléfono, lista los dispositivos y sustituye `DEVICE_ID` por cada ID antiguo. `r` revoca todos los registros. Para retirar NT9, detenlo y elimina el directorio de estado si ya no hace falta, junto con la CA del teléfono. Retira el permiso de Accesibilidad del terminal si se concedió solo para NT9.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## Usar las cinco teclas

| Tecla | Gesto y efecto |
| --- | --- |
| **Agente** | Desliza la fila horizontalmente. Desktop activa la aplicación, Next cambia de terminal y Restore al final de la fila recupera una sesión. |
| **Espacio** | Toca y elige un escritorio accesible. Un doble toque en 250 ms vuelve al anterior. La celda 9 es **Volver** cuando no hay escritorio 9. Si no hay atajos directos, usa los controles izquierda y derecha si están disponibles. Activa los atajos en **Teclado → Funciones rápidas de teclado → Mission Control**. |
| **Tecla mágica** | Abre **Navegador**, **Editor** y seis frases. Al confirmarse la activación de la app aparece su panel táctil con seis controles. El navegador ofrece atrás, adelante, recargar, barra de direcciones, abrir y cerrar pestaña. Las pulsaciones largas correspondientes cambian de pestaña, fuerzan la recarga, copian la URL, abren una ventana o recuperan una pestaña. El editor permite deshacer, seleccionar todo, copiar, pegar, añadir un salto de línea y guardar. |
| **Entrada** | Un toque abre el panel y dos en 300 ms abren el teclado. ⇄ cambia la vista. En el panel, Atrás sale y mantenerlo 600 ms envía Esc. |
| **Dictado** | En el modo `dual` de Doubao, una pulsación breve alterna entre inicio y parada. Mantén 500 ms para hablar y suelta para terminar. La configuración inicial no tiene atajo. Ajústalo al programa de dictado del Mac. Deshacer · ⌥⌫ · Retroceso · Salto |

**Panel táctil** ↓ Volver → Central → Clic der. → Izquierdo → Dictado

Mantén pulsado el botón izquierdo y arrastra con otro dedo. Desplázate con dos dedos. También puedes mantener 450 ms para arrastrar.

**Tecla mágica 2/2** · Desliza a la izquierda o toca el título. Asigna aplicaciones, atajos o frases a nueve casillas en **Ajustes → Tecla mágica → Personalizar · 3×3**

**Configurar agentes.** Claude Code, Codex y Pi están fijados de forma predeterminada. La cuarta columna puede cambiar. Instala los CLI correspondientes y tmux para iniciar o recuperar sesiones. Usa `node bin/nt9.mjs config` para editar la configuración del Host. NT9 solo guarda ubicaciones de terminal que puede confirmar, así que algunas ventanas o pestañas en segundo plano pueden no ser accesibles. [Detalles del historial][recall]

## Configurar los dos idiomas

- **Interfaz** usa la opción de NT9 guardada en el navegador del teléfono. Elígela al enlazar, en la configuración inicial o en **Ajustes → Avanzado → General**. Hay tres idiomas por página. El predeterminado es inglés.
- **Frases** usa una opción independiente que guarda el Host en **Ajustes → Avanzado → Teclas → Seis frases**. El predeterminado también es inglés. Las seis teclas corresponden, en orden, a Corregir y probar, Progreso, Recibido, De acuerdo, Revisar y Continuar. Un toque escribe la frase. Mantener 500 ms añade Intro. Si no se confirma el borrador, se vuelve a escribir la frase completa. El código de idioma aparece si la interfaz está en otro idioma. Toca una frase en ajustes para editarla en el Mac y guárdala vacía para restaurar su valor inicial. [Detalles de idiomas][i18n]

Ambos selectores ofrecen los mismos 11 idiomas.

## Configurar el dictado y el audio

Para el micrófono del Mac, edita `dictate` en la configuración del Host. El modo `dual` de Doubao usa `rightalt+space` y `rightcmd`. Otros modos del Mac son `toggle` (un atajo), `startstop` (dos) y `hold` (solo mientras mantienes la tecla). El aviso indica que se envió el atajo. Comprueba la grabación en la app del Mac.

El **micrófono del teléfono** es opcional y requiere captura desde el navegador y WebCodecs Opus. Para dictar en directo, el Mac necesita libopus, BlackHole 2ch y Doubao en modo `dual`. Elige BlackHole 2ch en Doubao y conserva la entrada y la salida predeterminadas del sistema. En **Ajustes → Probar**, permite el acceso al micrófono, prueba el nivel durante 5 segundos y elige **Teléfono** en Sonido. Toca Dictado para iniciar o detener, o mantén y suelta para finalizar. Mantén la página visible. Cada sesión dura como máximo unos 149 segundos. Para volver, elige **Mac** y restaura la detección automática en Doubao. [Configuración y pruebas de audio][mic]

<a id="screenshots"></a>

## Capturas de pantalla

1. [Vista real de agentes en inglés, conectada a un Mac simulado con sesiones de ejemplo.](docs/screenshots/03-agent.png)
2. [Escritorios accesibles y celda Volver.](docs/screenshots/05-workspace.png)
3. [Tecla mágica con dos apps y seis frases.](docs/screenshots/06-magic.png)
4. [Panel táctil con teclas laterales](docs/screenshots/07-input.png)
5. [Dictado con cuatro controles en las esquinas](docs/screenshots/09-dictate.png)
6. [Vista general de ajustes y acceso a la prueba del micrófono.](docs/screenshots/10-settings.png)

## Pruebas y límites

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

El [script de capturas](docs/capture-screenshots.mjs) usa el cliente y los dobles de prueba del repositorio. La [verificación de documentación](docs/verify-readmes.mjs) se ejecuta sin conexión. Los comandos de inicio rápido son para un Mac real. `npm run test:host` y `npm run test:live` pueden afectar al escritorio activo y se reservan para pruebas deliberadas en el Mac. [Guía técnica histórica en chino][history]

## Agradecimientos y licencias

Gracias a los responsables de [ws][ws] por el servidor WebSocket incluido ([licencia MIT][ws-license]) y a [Playwright][playwright] por las pruebas de navegador (Apache-2.0, solo para desarrollo). NT9 usa Node.js y los frameworks de macOS. Android Platform-Tools, tmux, los CLI de agentes, Doubao, libopus y BlackHole son herramientas o integraciones opcionales independientes. [Notas sobre reutilización][reuse]

El repositorio de NT9 no contiene un archivo de licencia general. El código incluido conserva los avisos de origen.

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
