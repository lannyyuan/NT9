# Virtual NT9 R4

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)

Mit NT9 wird ein ungenutztes Smartphone zur Mac-Fernbedienung mit fünf Tasten. Über die Webseite im Querformat lassen sich Agentensitzungen und Schreibtische wieder aufrufen, Apps öffnen, der Zeiger bewegen und das Diktat steuern. Der lokale Host auf dem Mac führt die Aktionen aus.

[Schnellstart](#quick-start) · [R4-Quellcode und Prüfung][r4]

![Die echte Agentenansicht auf Englisch, mit einem simulierten Mac und Beispielsitzungen.](docs/screenshots/03-agent.png)

*Die echte Agentenansicht auf Englisch, mit einem simulierten Mac und Beispielsitzungen.*

Die [Screenshots](#screenshots) stammen aus Playwright Chromium bei 844×390 CSS-Pixeln über Loopback. USB-C ist die Bezeichnung dieser Verbindung auf der Seite. WLAN ist in der Simulation deaktiviert. Ein echtes Telefon, Systemeingaben und ein echtes Mikrofon wurden bei der Aufnahme nicht verwendet.

<a id="quick-start"></a>

## Mac-Host installieren

Vorausgesetzt werden ein Apple-Silicon-Mac, Node.js 22+ und die Xcode Command Line Tools. R4 wurde auf einem Mac M4 geprüft. Windows-, Linux- und Intel-Mac-Hosts sind ungeprüft. Verwenden Sie den Quellcode aus dem privaten Repository. Öffnen Sie eine vorhandene Arbeitskopie direkt im Terminal. Beim ersten Start wird das native Hilfsprogramm kompiliert. Die Grundfunktionen benötigen zur Laufzeit keine npm-Pakete.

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

Installieren Sie Android Platform-Tools auf dem Mac. Aktivieren Sie USB-Debugging am Android-Gerät, schließen Sie es per Datenkabel an und erlauben Sie auf dem Gerät den Zugriff für diesen Mac. Starten Sie NT9 in einem Terminal und `adb reverse` in einem zweiten. Öffnen Sie `http://localhost:9909/` in Chrome für Android. Richten Sie die Weiterleitung nach erneutem Anstecken bei Bedarf wieder ein.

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
| **Agent** | Antippen zeigt die Spalten. Das oberste Feld ruft das nächste zuletzt verwendete Terminal auf. Wiederholtes Antippen innerhalb von 1,6 s geht die Historie durch. Antippen eines Projekts springt direkt dorthin. Halten Sie das oberste Feld 500 ms gedrückt und lassen Sie es los, oder öffnen Sie **Alle**, um Orte sowie neue und wiederherstellbare Sitzungen zu sehen. Eigene GUI-Felder öffnen konfigurierte Desktop-Apps. |
| **Bereich** | Antippen und einen erreichbaren Schreibtisch wählen. Ein Doppeltipp innerhalb von 250 ms kehrt zurück. Fehlt Schreibtisch 9, steht in Feld 9 **Zurück**. Ohne Direkttasten verwendet man die Links-/Rechts-Bedienung, falls verfügbar. Direkttasten lassen sich unter **Tastatur → Tastaturkurzbefehle → Mission Control** aktivieren. |
| **Magietaste** | Zeigt **Browser**, **Editor** und sechs Texte. Sobald die App aktiviert wurde, erscheinen Trackpad und sechs Bedienelemente. Kurz drücken für zurück, vor, neu laden, Adresszeile, neuer Tab oder Tab schließen. Die zugehörigen langen Drücke wechseln Tabs, laden ohne Cache, kopieren die URL, öffnen ein Fenster oder holen einen Tab zurück. Im Editor gibt es Rückgängig, Alles auswählen, Kopieren, Einfügen, Umbruch und Speichern. |
| **Rücktaste** | Antippen löscht ein Zeichen und zeigt 10 s lang Schnelllöschen für Wort, Satz, Zeile oder Eingabefeld. Eine Auswahl startet die Zeit erneut. 500 ms halten wechselt ins Trackpad oder zurück. Horizontal über die Taste streichen bewegt zeichen- oder wortweise, vertikal zeilenweise. Der Löschumfang hängt von der aktiven App ab. |
| **Diktat** | Im Doubao-Modus `dual` schaltet ein kurzer Druck um. Nach 500 ms Halten kann man bei gedrückter Taste sprechen und durch Loslassen beenden. Standardmäßig fehlt ein Kurzbefehlsprofil. Stellen Sie die Taste passend zur Mac-Diktat-App ein. |

Auf dem Trackpad bewegt ein Finger den Zeiger. Antippen oder doppelt antippen klickt. Halten Sie etwa 350 ms oder lassen Sie den zweiten Tipp gedrückt, um anschließend zu ziehen. Tippen mit zwei Fingern löst einen Rechtsklick aus, Streichen mit zwei Fingern scrollt. Die Leiste bietet Rückgängig, Rechtsklick, Einfügen und Kopieren. Beim Schnelllöschen wird sie kurz ausgetauscht.

**Agenten einrichten.** Standardmäßig sind Claude Code, Codex und Pi angeheftet. Die vierte Spalte kann wechseln. Für Start und Wiederaufnahme sind die jeweiligen CLIs und tmux nötig. Bearbeiten Sie die Host-Konfiguration mit `node bin/nt9.mjs config`. NT9 merkt sich nur sicher erkannte Terminalpositionen. Manche Fenster oder Hintergrund-Tabs sind daher nicht direkt erreichbar. [Details zur Historie][recall]

## Die zwei Sprachen einstellen

- **Oberfläche** folgt der im Telefonbrowser gespeicherten NT9-Auswahl. Die Sprache lässt sich beim Koppeln, in der Ersteinrichtung und in **Einstellungen → Erweitert → Allgemein** wählen, mit drei Sprachen pro Seite. Standard ist Englisch.
- **Texte** werden gesondert auf dem Host gespeichert, über **Einstellungen → Erweitert → Tasten → Sechs Texte**. Standard ist ebenfalls Englisch. Die Tasten stehen für Fix + Test, Fortschritt, Verstanden, Zustimmen, Prüfen und Weiter, in dieser Reihenfolge. Der Text wird am Mac-Cursor eingefügt, ohne Return oder Absenden. Ein Sprachkürzel zeigt eine Abweichung zur Oberfläche an. Durch Antippen im Einstellungsbereich lässt sich der Text am Mac bearbeiten. Leer speichern setzt ihn zurück. [Sprachdetails][i18n]

In beiden Einstellungen stehen dieselben 11 Sprachen zur Auswahl.

## Diktat und Audio einrichten

Stellen Sie für das Mac-Mikrofon `dictate` in der Host-Konfiguration ein. Doubao nutzt im Modus `dual` die Kurzbefehle `rightalt+space` und `rightcmd`. Weitere Mac-Modi sind `toggle` (ein Kurzbefehl), `startstop` (zwei) und `hold` (nur beim Halten sprechen). Die Rückmeldung bestätigt das Auslösen des Kurzbefehls. Den Aufnahmestatus zeigt die Mac-App.

Das optionale **Telefonmikrofon** braucht Browser-Mikrofonzugriff und WebCodecs Opus. Für das Live-Diktat benötigt der Mac libopus, BlackHole 2ch und Doubao im Modus `dual`. Wählen Sie BlackHole 2ch nur in Doubao. Lassen Sie die Standardgeräte des Systems eingestellt. Unter **Einstellungen → Test** erlauben Sie den Mikrofonzugriff, starten den 5-Sekunden-Pegeltest und wählen **Telefon** im Bereich Ton. Start und Stopp per Tippen auf Diktat, beim Halten per Loslassen. Lassen Sie die Seite sichtbar. Eine Sitzung dauert höchstens etwa 149 Sekunden. Wählen Sie zum Wechsel zurück **Mac** und stellen Sie in Doubao die automatische Erkennung wieder her. [Audioeinrichtung und Nachweise][mic]

<a id="screenshots"></a>

## Screenshots

<details>
<summary>Englische Schrittfolge öffnen</summary>

![Kopplungsseite mit leerem Codefeld.](docs/screenshots/01-pairing.png)

*Kopplungsseite mit leerem Codefeld.*

![Ersteinrichtung mit Mikrofon, Sprache und Design.](docs/screenshots/02-setup.png)

*Ersteinrichtung mit Mikrofon, Sprache und Design.*

![Alle Positionen in einer Codex-Beispielspalte.](docs/screenshots/04-agent-places.png)

*Alle Positionen in einer Codex-Beispielspalte.*

![Erreichbare Schreibtische und das Feld Zurück.](docs/screenshots/05-workspace.png)

*Erreichbare Schreibtische und das Feld Zurück.*

![Magietaste mit zwei Apps und sechs Texten.](docs/screenshots/06-magic.png)

*Magietaste mit zwei Apps und sechs Texten.*

![Schnelllöschen nach einem simulierten Tastendruck.](docs/screenshots/07-quick-delete.png)

*Schnelllöschen nach einem simulierten Tastendruck.*

![Trackpad mit vier Bedienelementen.](docs/screenshots/08-trackpad.png)

*Trackpad mit vier Bedienelementen.*

![Diktat mit einem simulierten Startbefehl.](docs/screenshots/09-dictate.png)

*Diktat mit einem simulierten Startbefehl.*

![Einstellungsübersicht und Mikrofontest.](docs/screenshots/10-settings.png)

*Einstellungsübersicht und Mikrofontest.*

![Verbindungseinstellungen im Loopback-Aufbau.](docs/screenshots/11-connections.png)

*Verbindungseinstellungen im Loopback-Aufbau.*

![Oberflächensprache in Allgemein.](docs/screenshots/12-interface-language.png)

*Oberflächensprache in Allgemein.*

![Texte auf Französisch bei englischer Oberfläche.](docs/screenshots/13-phrase-language.png)

*Texte auf Französisch bei englischer Oberfläche.*

</details>

## Tests und Grenzen

[Der R4-Prüfstand][r4] dokumentiert isolierte Chromium- und WebKit-Tests, den USB-Aufruf der Seite auf einem Xiaomi 8 sowie synthetische Audiotests. Der ältere CLI-Test erwartet noch neun statt acht Felder der Magietaste. Die vollständige iPhone-Abnahme, neun Übersetzungsentwürfe, echte Sprache und die Wiederherstellung nach Verbindungsabbruch sind weiter zu prüfen. Wachhalten hängt von Browser und Betriebssystem ab. Die fünf Tasten bieten keine Bildschirmsperre. Das Telefon sendet begrenzte Aktionen und bei Bedarf Audio getrennt davon. Der private Kopplungsschlüssel bleibt im Browser, der Host speichert öffentliche Schlüssel.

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
