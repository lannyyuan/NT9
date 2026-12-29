# Virtual NT9 R6.5

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
<!--
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)
Updated 2026-12-28 (UTC+8) · 6 PNG + HTML
Updated 2026-12-28 (UTC+8) · ad2cc6e · Eingabe / Eigene 3×3
Updated 2026-12-29 (UTC+8) · 6 GIF × 7.2 s · PNG + HTML
Updated 2026-12-29 23:28 (UTC+8) · R6.4 · 11 README · 6 GIF
Updated 2026-12-29 23:40 (UTC+8) · v6.5.0 · 8 PNG + Mi 8 Demo
-->

Mit NT9 wird ein ungenutztes Smartphone zur Mac-Fernbedienung mit fünf Tasten. Über die Webseite im Querformat lassen sich Agentensitzungen und Schreibtische wieder aufrufen, Apps öffnen, der Zeiger bewegen und das Diktat steuern. Der lokale Host auf dem Mac führt die Aktionen aus.

**Getestet auf** · ARM64 (macOS) · Intel x64 (Linux)

[Schnellstart](#quick-start) · [R6.4 · Mi 8](docs/R6.4.md) · [LAN](docs/R6-LAN.md)

[Mac Host Setup and Dictation Hotkeys](docs/HOWTO-Mac.md) · [**v6.5.0 ZIP**](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/Virtual-NT9-6.5.0.zip) · [Release](https://github.com/lannyyuan/NT9/releases/latest) · [PNG](docs/screenshots/05-workspace.png)

[**▶ Mi 8 Demo · Agent**](docs/demo/NT9-Agent-Mi8.mp4) · [MP4](https://github.com/lannyyuan/NT9/releases/download/v6.5.0/NT9-Agent-Mi8.mp4) · [Screenshots · 8 PNG](#r65)

<pre><img width="760" height="352" src="docs/screenshots/03-agent.gif" alt="Die echte Agentenansicht auf Englisch, mit einem simulierten Mac und Beispielsitzungen."> <img width="760" height="352" src="docs/screenshots/05-workspace.gif" alt="Erreichbare Schreibtische und das Feld Zurück."> <img width="760" height="352" src="docs/screenshots/06-magic.gif" alt="Magietaste mit zwei Apps und sechs Texten."> <img width="760" height="352" src="docs/screenshots/07-input.gif" alt="Trackpad mit neu belegten Seitentasten"> <img width="760" height="352" src="docs/screenshots/09-dictate.gif" alt="Diktat mit vier Eckfunktionen"> <img width="760" height="352" src="docs/screenshots/10-settings.gif" alt="Einstellungsübersicht und Mikrofontest."></pre>

[↔ Seitlich wischen · Galerie herunterladen](https://github.com/lannyyuan/NT9/raw/refs/heads/main/docs/NT9-Gallery.html)

R4 · Die [Screenshots](#screenshots) stammen aus Playwright Chromium bei 844×390 CSS-Pixeln über Loopback. USB-C ist die Bezeichnung dieser Verbindung auf der Seite. WLAN ist in der Simulation deaktiviert. Ein echtes Telefon, Systemeingaben und ein echtes Mikrofon wurden bei der Aufnahme nicht verwendet.

<a id="r65"></a>

**R6.5 · Screenshots** · 1688 × 780 · Chromium · Demo Mac

<a href="docs/screenshots/r65/01-agent.png"><img width="48%" alt="Agent" src="docs/screenshots/r65/01-agent.png"></a> <a href="docs/screenshots/r65/02-workspace.png"><img width="48%" alt="Workspace" src="docs/screenshots/r65/02-workspace.png"></a>

<a href="docs/screenshots/r65/03-magic.png"><img width="48%" alt="Magic" src="docs/screenshots/r65/03-magic.png"></a> <a href="docs/screenshots/r65/04-trackpad.png"><img width="48%" alt="Trackpad" src="docs/screenshots/r65/04-trackpad.png"></a>

<a href="docs/screenshots/r65/05-keyboard.png"><img width="48%" alt="Keyboard" src="docs/screenshots/r65/05-keyboard.png"></a> <a href="docs/screenshots/r65/06-dictate.png"><img width="48%" alt="Dictate" src="docs/screenshots/r65/06-dictate.png"></a>

<a href="docs/screenshots/r65/07-connection.png"><img width="48%" alt="Connection" src="docs/screenshots/r65/07-connection.png"></a> <a href="docs/screenshots/r65/08-appearance.png"><img width="48%" alt="Appearance" src="docs/screenshots/r65/08-appearance.png"></a>

<a id="quick-start"></a>

## Mac-Host installieren

macOS · Node.js 24+ · Xcode Command Line Tools · Android Platform-Tools (USB)

Fehlen die Command Line Tools, führen Sie zuerst `xcode-select --install` aus.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

Erlauben Sie dem Terminal, das NT9 startet, den Zugriff unter **Systemeinstellungen → Datenschutz & Sicherheit → Bedienungshilfen** und starten Sie den Host danach neu. Prüfen Sie mit `doctor` Berechtigungen und erreichbare Schreibtische. Starten Sie zunächst mit `--dry-run`, um die Tasten ohne Aktionen auf dem Mac auszuprobieren. Lassen Sie das Host-Terminal geöffnet.

## Telefon verbinden

### Android über USB-C

Installieren Sie Android Platform-Tools auf dem Mac. Aktivieren Sie USB-Debugging am Android-Gerät, schließen Sie es per Datenkabel an und erlauben Sie auf dem Gerät den Zugriff für diesen Mac. Starten Sie NT9 in einem Terminal und `adb reverse` in einem zweiten. Öffnen Sie `http://localhost:9909/r6/` in Chrome für Android. Richten Sie die Weiterleitung nach erneutem Anstecken bei Bedarf wieder ein.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### WLAN über HTTPS

Verbinden Sie beide Geräte mit demselben vertrauenswürdigen LAN. Nutzen Sie Safari auf dem iPhone oder Chrome auf Android. Ersetzen Sie die Beispiel-IP durch die private IPv4-Adresse des Macs. `ipconfig getifaddr en0` zeigt sie an, falls das WLAN `en0` verwendet. Übertragen Sie nur `.nt9/tls/nt9-ca.crt` auf das Telefon. Installieren Sie diese Datei auf Android als CA-Zertifikat. Auf dem iPhone installieren Sie das Profil unter **Einstellungen → Allgemein → VPN und Geräteverwaltung** und aktivieren das vollständige Vertrauen unter **Allgemein → Info → Zertifikatsvertrauenseinstellungen**. Öffnen Sie die HTTPS-Adresse aus dem NT9-Terminal. Erstellen Sie bei einem IP-Wechsel ein neues Zertifikat und koppeln Sie an der neuen Adresse erneut.

Der Befehl erstellt das Zertifikat mit OpenSSL unter macOS und hält mit `--usb` den USB-Zugang offen.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth Low Energy

Fügen Sie dem Host-Startbefehl `--ble` hinzu und erlauben Sie Bluetooth auf dem Mac, wenn er nachfragt. Laden und koppeln Sie zuerst die echte Seite per USB oder HTTPS. Öffnen Sie in einem Browser mit Web Bluetooth wie Chrome für Android **Einstellungen → Verbindung → Bluetooth**, wählen Sie NT9 und bestätigen Sie mögliche Systemabfragen. Wenn NT9 nicht erscheint, prüfen Sie `bluetooth` in `status`. BLE überträgt Steuerbefehle und optional Audio. Die Seite wird über USB oder HTTPS geladen, die zwischengespeicherte USB-Seite lässt sich offline öffnen. Beim Verlust von USB kann die Verbindung zu einem bereits autorisierten BLE-Gerät wechseln, wenn es verfügbar ist. Safari auf dem iPhone nutzt HTTPS. [Verbindungsdetails][connections]

## Koppeln und starten

1. Öffnen Sie den QR-Link für Ihre Verbindung oder geben Sie auf dem Telefon den achtstelligen Kopplungscode ein. Mit `p` im Host-Terminal erstellen Sie einen neuen Code. Er ist einmalig verwendbar und gilt 120 Sekunden.
2. Vergleichen Sie die sechs Ziffern auf Telefon und Mac. Geben Sie bei Übereinstimmung `y` im Host-Terminal ein, sonst `n`. Wählen Sie anschließend Verbindung, Mikrofon, Design und Sprache und tippen Sie auf **Starten**. Lassen Sie für den ersten Versuch das **Mac-Mikrofon** ausgewählt.
3. Öffnen Sie zur Wiederverbindung dieselbe Browseradresse. USB und HTTPS sind verschiedene Ursprünge mit möglicherweise getrennten Registrierungen. Jeweils eine Seite kann den Host steuern. Beenden Sie den Probelauf, bevor Sie den gewählten Startbefehl ohne `--dry-run` starten. Testen Sie in einem Wegwerfdokument.

Im Terminal zeigt `s` den Status und `q` beendet NT9. Listen Sie beim Gerätewechsel die Registrierungen und ersetzen Sie `DEVICE_ID` unten durch die jeweilige alte ID. `r` im Host-Terminal widerruft alle. Zum Entfernen stoppen Sie NT9 und löschen bei Bedarf das lokale Zustandsverzeichnis sowie die CA vom Telefon. Widerrufen Sie die Bedienungshilfen-Berechtigung des Terminals, wenn sie allein für NT9 eingerichtet wurde.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## Die fünf Tasten verwenden

| Taste | Geste und Wirkung |
| --- | --- |
| **Agent** | Wischen Sie horizontal durch die Zeile. Desktop aktiviert die App, Next wechselt das Terminal und Restore am Zeilenende öffnet eine gespeicherte Sitzung. |
| **Bereich** | Antippen und einen erreichbaren Schreibtisch wählen. Ein Doppeltipp innerhalb von 250 ms kehrt zurück. Fehlt Schreibtisch 9, steht in Feld 9 **Zurück**. Ohne Direkttasten verwendet man die Links-/Rechts-Bedienung, falls verfügbar. Direkttasten lassen sich unter **Tastatur → Tastaturkurzbefehle → Mission Control** aktivieren. |
| **Magietaste** | Zeigt **Browser**, **Editor** und sechs Texte. Sobald die App aktiviert wurde, erscheinen Trackpad und sechs Bedienelemente. Kurz drücken für zurück, vor, neu laden, Adresszeile, neuer Tab oder Tab schließen. Die zugehörigen langen Drücke wechseln Tabs, laden ohne Cache, kopieren die URL, öffnen ein Fenster oder holen einen Tab zurück. Im Editor gibt es Rückgängig, Alles auswählen, Kopieren, Einfügen, Umbruch und Speichern. |
| **Eingabe** | Einmal tippen öffnet das Trackpad, zweimal in 300 ms die Tastatur. ⇄ wechselt die Ansicht. Zurück beendet den Mausmodus, 600 ms halten sendet Esc. |
| **Diktat** | Im Doubao-Modus `dual` schaltet ein kurzer Druck um. Nach 500 ms Halten kann man bei gedrückter Taste sprechen und durch Loslassen beenden. Standardmäßig fehlt ein Kurzbefehlsprofil. Stellen Sie die Taste passend zur Mac-Diktat-App ein. Rückgängig · ⌥⌫ · Rücktaste · Umbruch |

**Trackpad** ↓ Zurück → Mitte → Rechtsklick → Links → Diktat

Links halten und mit einem zweiten Finger ziehen. Zwei Finger scrollen. Auch 450 ms langes Drücken startet das Ziehen.

**Magietaste 2/2** · Nach links wischen oder den Titel antippen. Neun Felder für Apps, Kurzbefehle oder Texte finden Sie unter **Einstellungen → Magietaste → Eigene · 3×3**

**Agenten einrichten.** Standardmäßig sind Claude Code, Codex und Pi angeheftet. Die vierte Spalte kann wechseln. Für Start und Wiederaufnahme sind die jeweiligen CLIs und tmux nötig. Bearbeiten Sie die Host-Konfiguration mit `node bin/nt9.mjs config`. NT9 merkt sich nur sicher erkannte Terminalpositionen. Manche Fenster oder Hintergrund-Tabs sind daher nicht direkt erreichbar. [Details zur Historie][recall]

## Die zwei Sprachen einstellen

- **Oberfläche** folgt der im Telefonbrowser gespeicherten NT9-Auswahl. Die Sprache lässt sich beim Koppeln, in der Ersteinrichtung und in **Einstellungen → Erweitert → Allgemein** wählen, mit drei Sprachen pro Seite. Standard ist Englisch.
- **Texte** werden gesondert auf dem Host gespeichert, über **Einstellungen → Erweitert → Tasten → Sechs Texte**. Standard ist ebenfalls Englisch. Die Tasten stehen für Fix + Test, Fortschritt, Verstanden, Zustimmen, Prüfen und Weiter, in dieser Reihenfolge. Antippen fügt Text ein, 500 ms halten sendet zusätzlich Return. Bei unklarem Entwurf wird der gesamte Text erneut eingegeben. Ein Sprachkürzel zeigt eine Abweichung zur Oberfläche an. Durch Antippen im Einstellungsbereich lässt sich der Text am Mac bearbeiten. Leer speichern setzt ihn zurück. [Sprachdetails][i18n]

In beiden Einstellungen stehen dieselben 11 Sprachen zur Auswahl.

## Diktat und Audio einrichten

Stellen Sie für das Mac-Mikrofon `dictate` in der Host-Konfiguration ein. Doubao nutzt im Modus `dual` die Kurzbefehle `rightalt+space` und `rightcmd`. Weitere Mac-Modi sind `toggle` (ein Kurzbefehl), `startstop` (zwei) und `hold` (nur beim Halten sprechen). Die Rückmeldung bestätigt das Auslösen des Kurzbefehls. Den Aufnahmestatus zeigt die Mac-App.

Das optionale **Telefonmikrofon** braucht Browser-Mikrofonzugriff und WebCodecs Opus. Für das Live-Diktat benötigt der Mac libopus, BlackHole 2ch und Doubao im Modus `dual`. Wählen Sie BlackHole 2ch nur in Doubao. Lassen Sie die Standardgeräte des Systems eingestellt. Unter **Einstellungen → Test** erlauben Sie den Mikrofonzugriff, starten den 5-Sekunden-Pegeltest und wählen **Telefon** im Bereich Ton. Start und Stopp per Tippen auf Diktat, beim Halten per Loslassen. Lassen Sie die Seite sichtbar. Eine Sitzung dauert höchstens etwa 149 Sekunden. Wählen Sie zum Wechsel zurück **Mac** und stellen Sie in Doubao die automatische Erkennung wieder her. [Audioeinrichtung und Nachweise][mic]

<a id="screenshots"></a>

## Screenshots

1. [Die echte Agentenansicht auf Englisch, mit einem simulierten Mac und Beispielsitzungen.](docs/screenshots/03-agent.png)
2. [Erreichbare Schreibtische und das Feld Zurück.](docs/screenshots/05-workspace.png)
3. [Magietaste mit zwei Apps und sechs Texten.](docs/screenshots/06-magic.png)
4. [Trackpad mit neu belegten Seitentasten](docs/screenshots/07-input.png)
5. [Diktat mit vier Eckfunktionen](docs/screenshots/09-dictate.png)
6. [Einstellungsübersicht und Mikrofontest.](docs/screenshots/10-settings.png)

## Tests und Grenzen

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

Das [Screenshot-Skript](docs/capture-screenshots.mjs) nutzt die Clientseite und Testattrappen aus dem Repository. Die [Dokumentationsprüfung](docs/verify-readmes.mjs) läuft offline. Die Schnellstartbefehle oben sind für einen echten Mac gedacht. `npm run test:host` und `npm run test:live` können den Vordergrund ändern und sind für bewusste Mac-Tests gedacht. [Historischer technischer Leitfaden (Chinesisch)][history]

## Danksagung und Lizenzen

Danke an [ws][ws] für den eingebundenen WebSocket-Server ([MIT-Lizenz][ws-license]) und an [Playwright][playwright] für Browsertests (Apache-2.0, nur Entwicklung). NT9 verwendet Node.js und macOS-Systemframeworks. Android Platform-Tools, tmux, die Agenten-CLIs, Doubao, libopus und BlackHole sind separate optionale Werkzeuge oder Integrationen. [Hinweise zur Wiederverwendung][reuse]

Das NT9-Repository enthält keine projektweite Lizenzdatei. Der mitgelieferte Code behält die Hinweise der Ursprungsprojekte.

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
