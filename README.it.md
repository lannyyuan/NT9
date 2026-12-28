# Virtual NT9 R4

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · **Italiano** · [Русский](README.ru.md)
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)

Trasforma uno smartphone inutilizzato in un comando a cinque tasti per Mac. Dalla pagina web in orizzontale puoi ritrovare le sessioni degli agenti, cambiare scrivania, aprire app, muovere il puntatore e controllare la dettatura. L’Host locale sul Mac esegue le azioni.

[Avvio rapido](#quick-start) · [Sorgenti e verifiche di R4][r4]

![La vera pagina inglese degli agenti, connessa a un Mac simulato con sessioni di esempio.](docs/screenshots/03-agent.png)

*La vera pagina inglese degli agenti, connessa a un Mac simulato con sessioni di esempio.*

Le [schermate](#screenshots) sono state acquisite con Playwright Chromium a 844×390 pixel CSS in loopback. USB-C è l’etichetta mostrata per questa connessione. Il Wi-Fi è disattivato nella simulazione. Non sono serviti un telefono fisico, input di sistema o un microfono reale.

<a id="quick-start"></a>

## Installare l’Host sul Mac

Servono un Mac Apple Silicon, Node.js 22+ e gli strumenti da riga di comando di Xcode. Le verifiche R4 comprendono un Mac M4. Gli host Windows, Linux e Mac Intel non sono stati verificati. Usa i sorgenti del repository privato. Se hai già una copia di lavoro, aprila in Terminale. Al primo avvio viene compilato l’ausiliario nativo. La tastiera di base non richiede pacchetti npm in esecuzione.

Se mancano gli strumenti da riga di comando, esegui prima `xcode-select --install`.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

Su macOS, autorizza il terminale che avvia NT9 in **Impostazioni di Sistema → Privacy e Sicurezza → Accessibilità**, quindi riavvia l’Host. Controlla i permessi e le scrivanie disponibili con `doctor`. Inizia con `--dry-run` per provare i comandi senza eseguire azioni sul Mac. Lascia aperto il terminale dell’Host.

## Collegare il telefono

### Android via USB-C

Installa Android Platform-Tools sul Mac. Attiva il debug USB su Android, usa un cavo dati e autorizza il Mac sul telefono. Avvia NT9 in un terminale ed esegui `adb reverse` in un secondo. Apri `http://localhost:9909/` in Chrome per Android. Dopo aver ricollegato il cavo, ripristina l’inoltro se serve.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi via HTTPS

Usa la stessa LAN attendibile. Su iPhone usa Safari, su Android Chrome. Sostituisci l’IP di esempio con l’IPv4 privato del Mac. Se la connessione Wi-Fi usa `en0`, puoi trovarlo con `ipconfig getifaddr en0`. Trasferisci al telefono solo `.nt9/tls/nt9-ca.crt`. Su Android installalo come certificato CA. Su iPhone installa il profilo in **Impostazioni → Generali → VPN e gestione dispositivo**, poi abilita l’attendibilità completa in **Generali → Info → Impostazioni attendibilità certificati**. Apri l’indirizzo HTTPS indicato da NT9. Se cambia l’IP, rigenera il certificato e ripeti l’abbinamento al nuovo indirizzo.

Il comando crea il certificato con OpenSSL di macOS e mantiene l’accesso USB con `--usb`.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth Low Energy

Aggiungi `--ble` al comando di avvio e autorizza Bluetooth sul Mac se richiesto. Prima carica e abbina la pagina reale via USB o HTTPS. In un browser con Web Bluetooth, come Chrome per Android, apri **Impostazioni → Connessione → Bluetooth**, seleziona NT9 e accetta l’eventuale richiesta di sistema. Se il dispositivo non compare, controlla `bluetooth` in `status`. BLE trasporta i comandi e l’audio opzionale. La pagina si carica tramite USB o HTTPS e la copia USB in cache può aprirsi offline. Se cade USB, il controllo può passare a un dispositivo BLE già autorizzato, se disponibile. Safari su iPhone usa HTTPS. [Dettagli delle connessioni][connections]

## Abbinare e iniziare

1. Apri il link QR della connessione in uso oppure inserisci sul telefono il codice di 8 caratteri. Digita `p` nel terminale dell’Host per generarne uno nuovo. Il codice è monouso e scade dopo 120 secondi.
2. Confronta le sei cifre mostrate sul telefono e sul Mac. Digita `y` nel terminale dell’Host se coincidono oppure `n` per rifiutare. Scegli connessione, microfono, tema e lingua dell’interfaccia, quindi tocca **Inizia**. Alla prima prova lascia il **Microfono del Mac**.
3. Riapri lo stesso indirizzo nello stesso browser per riconnetterti. USB e HTTPS sono origini diverse e possono avere registrazioni distinte. Una sola pagina può controllare l’Host alla volta. Ferma la simulazione prima di rilanciare il comando scelto senza `--dry-run`. Prova in un documento temporaneo.

Nel terminale `s` mostra lo stato e `q` arresta il servizio. Per rimuovere un telefono, elenca i dispositivi e sostituisci `DEVICE_ID` con l’ID di ogni vecchia registrazione. `r` le revoca tutte. Per rimuovere NT9, arrestalo, elimina la cartella di stato locale se non serve più e rimuovi la CA dal telefono. Revoca il permesso di Accessibilità del terminale se era stato dato solo per NT9.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## Usare i cinque tasti

| Tasto | Gesto ed effetto |
| --- | --- |
| **Agente** | Tocca per vedere le colonne. La casella in cima richiama il successivo terminale recente. Ripeti entro 1,6 s per scorrere la cronologia o tocca un progetto per raggiungerlo. Tieni premuta la casella in cima 500 ms e rilascia, oppure apri **Tutto**, per vedere posizioni e sessioni da creare o ripristinare. Le caselle GUI aprono le app desktop configurate. |
| **Spazio** | Tocca e scegli una scrivania raggiungibile. Due tocchi entro 250 ms riportano alla precedente. La casella 9 diventa **Indietro** in assenza della scrivania 9. Senza abbreviazioni dirette, usa i controlli sinistra/destra quando disponibili. Attiva le abbreviazioni in **Tastiera → Abbreviazioni da tastiera → Mission Control**. |
| **Tasto magico** | Mostra **Browser**, **Editor** e sei frasi. Alla conferma dell’attivazione dell’app appare il trackpad con sei controlli. Nel browser puoi tornare indietro, avanzare, ricaricare, andare alla barra degli indirizzi, aprire o chiudere una scheda. Le pressioni prolungate corrispondenti cambiano scheda, forzano il ricaricamento, copiano l’URL, aprono una finestra o riaprono una scheda. L’editor offre Annulla, Seleziona tutto, Copia, Incolla, A capo e Salva. |
| **Cancella** | Un tocco cancella un carattere e mostra per 10 s la cancellazione rapida di parola, frase, riga o intero campo. Usare un’opzione riavvia il timer. Tieni premuto 500 ms per entrare nel trackpad o uscirne. Scorri sul tasto in orizzontale per spostarti per carattere o parola, in verticale per riga. Gli intervalli disponibili dipendono dall’app attiva. |
| **Dettatura** | In modalità `dual` di Doubao, un tocco breve alterna avvio e arresto. Tieni premuto per 500 ms per parlare a tasto premuto. Rilascia per terminare. Per impostazione predefinita non è configurata alcuna abbreviazione. Allineala all’app di dettatura sul Mac. |

Sul trackpad scorri con un dito per muovere il puntatore e tocca una o due volte per fare clic. Tieni premuto circa 350 ms prima di trascinare, oppure tieni premuto al secondo tocco. Tocca con due dita per il clic destro e scorri con due dita per far scorrere la pagina. La barra offre Annulla, Clic destro, Incolla e Copia. La cancellazione rapida la sostituisce temporaneamente.

**Configurare gli agenti.** Claude Code, Codex e Pi sono fissati di default. La quarta colonna può cambiare. Installa le CLI interessate e tmux per creare o ripristinare sessioni. Usa `node bin/nt9.mjs config` per modificare la configurazione dell’Host. NT9 registra le posizioni dei terminali solo quando può confermare il focus. Alcune finestre o schede in background potrebbero non essere raggiungibili. [Dettagli della cronologia][recall]

## Impostare le due lingue

- **Interfaccia** segue la scelta NT9 salvata nel browser del telefono. Sceglila durante l’abbinamento, nella configurazione iniziale o in **Impostazioni → Avanzate → Generali**. Ci sono tre lingue per pagina. Il valore predefinito è l’inglese.
- **Frasi** segue la scelta separata dell’Host, in **Impostazioni → Avanzate → Tasti → Sei frasi**. Anche qui il valore predefinito è l’inglese. In ordine, Correggi e testa, Avanzamento, Ricevuto, D’accordo, Rivedi e Continua. Inseriscono testo letterale al cursore del Mac senza premere Invio o inviare. Il codice indica una lingua diversa dall’interfaccia. Tocca una frase nelle impostazioni per modificarla sul Mac. Salvala vuota per ripristinare il testo iniziale. [Dettagli sulle lingue][i18n]

Entrambi i selettori offrono le stesse 11 lingue.

## Configurare dettatura e audio

Per il microfono del Mac, imposta `dictate` nella configurazione dell’Host. La modalità `dual` di Doubao usa `rightalt+space` e `rightcmd`. Gli altri modi del Mac sono `toggle` (un’abbreviazione), `startstop` (due) e `hold` (parla mentre tieni premuto). L’avviso indica l’invio dell’abbreviazione. Controlla la registrazione nell’app del Mac.

Il **microfono del telefono** è facoltativo e richiede acquisizione da microfono e WebCodecs Opus nel browser. Per la dettatura in diretta occorrono libopus, BlackHole 2ch e Doubao in modalità `dual` sul Mac. Seleziona BlackHole 2ch in Doubao e lascia invariati ingresso e uscita predefiniti del sistema. In **Impostazioni → Prova**, autorizza il microfono, esegui la prova di livello di 5 secondi e seleziona **Telefono** in Suono. Tocca Dettatura per avviare o fermare, oppure tieni premuto e rilascia per finire. Tieni visibile la pagina. Una sessione dura al massimo circa 149 secondi. Per tornare indietro scegli **Mac** e ripristina il rilevamento automatico in Doubao. [Impostazione e verifiche audio][mic]

<a id="screenshots"></a>

## Schermate

<details>
<summary>Apri il percorso illustrato in inglese</summary>

![Abbinamento con il campo del codice vuoto.](docs/screenshots/01-pairing.png)

*Abbinamento con il campo del codice vuoto.*

![Configurazione iniziale di microfono, lingua e tema.](docs/screenshots/02-setup.png)

*Configurazione iniziale di microfono, lingua e tema.*

![Tutte le posizioni di una colonna Codex di esempio.](docs/screenshots/04-agent-places.png)

*Tutte le posizioni di una colonna Codex di esempio.*

![Scrivanie raggiungibili e casella Indietro.](docs/screenshots/05-workspace.png)

*Scrivanie raggiungibili e casella Indietro.*

![Tasto magico con due app e sei frasi.](docs/screenshots/06-magic.png)

*Tasto magico con due app e sei frasi.*

![Cancellazione rapida dopo un tasto simulato.](docs/screenshots/07-quick-delete.png)

*Cancellazione rapida dopo un tasto simulato.*

![Trackpad e i suoi quattro controlli.](docs/screenshots/08-trackpad.png)

*Trackpad e i suoi quattro controlli.*

![Dettatura con risposta simulata al comando di avvio.](docs/screenshots/09-dictate.png)

*Dettatura con risposta simulata al comando di avvio.*

![Panoramica delle impostazioni e accesso alla prova del microfono.](docs/screenshots/10-settings.png)

*Panoramica delle impostazioni e accesso alla prova del microfono.*

![Impostazioni di connessione nell’ambiente di loopback.](docs/screenshots/11-connections.png)

*Impostazioni di connessione nell’ambiente di loopback.*

![Lingua dell’interfaccia in Generali.](docs/screenshots/12-interface-language.png)

*Lingua dell’interfaccia in Generali.*

![Frasi in francese, con interfaccia in inglese.](docs/screenshots/13-phrase-language.png)

*Frasi in francese, con interfaccia in inglese.*

</details>

## Test e limiti

[Il resoconto R4][r4] riporta test isolati in Chromium e WebKit, apertura della pagina USB su Xiaomi 8 e verifiche audio sintetiche. Riporta anche il vecchio test CLI che si aspetta nove caselle del tasto magico invece di otto. Restano da verificare l’accettazione completa su iPhone, nove traduzioni di interfaccia, la voce reale e il ripristino delle connessioni. La veglia dello schermo dipende da browser e sistema operativo. I cinque tasti non bloccano lo schermo. Il telefono invia azioni delimitate e, se attivo, audio su un percorso separato. La chiave privata resta nel browser e l’Host conserva le chiavi pubbliche.

```sh
npm ci
npx --no-install playwright-core install chromium webkit
npm test
npm run test:server
node --test --test-concurrency=1 --test-skip-pattern='no clipping or scrolling in any view' test/ui/client.test.mjs test/ui/i18n.test.mjs
node docs/capture-screenshots.mjs
node docs/verify-readmes.mjs
```

Lo [script di acquisizione](docs/capture-screenshots.mjs) usa il client e i sostituti di test del repository. Il [controllo della documentazione](docs/verify-readmes.mjs) si svolge offline. I comandi di avvio rapido sono per un Mac reale. `npm run test:host` e `npm run test:live` possono cambiare il desktop in primo piano e sono riservati alle prove intenzionali sul Mac. [Vecchia guida tecnica in cinese][history]

## Ringraziamenti e licenze

Grazie ai manutentori di [ws][ws] per il server WebSocket incluso ([licenza MIT][ws-license]) e a [Playwright][playwright] per i test nel browser (Apache-2.0, solo sviluppo). NT9 usa Node.js e i framework di sistema macOS. Android Platform-Tools, tmux, le CLI degli agenti, Doubao, libopus e BlackHole sono strumenti o integrazioni opzionali separati. [Note sul riuso][reuse]

Il repository NT9 non contiene un file di licenza generale. Il codice incluso conserva gli avvisi dei progetti di origine.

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
