# Virtual NT9 R4

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md) · [Português](README.pt.md) · [Italiano](README.it.md) · [Русский](README.ru.md)
Created 2026-12-26 (UTC+8) · Updated 2026-12-28 (UTC+8)

Transformez un téléphone inutilisé en clavier de commande à cinq touches pour Mac. La page Web en mode paysage permet de retrouver des sessions d’agents, de changer de bureau, d’ouvrir des apps et de commander le pointeur ou la dictée. Les actions sont exécutées par un hôte local sur le Mac.

[Démarrage rapide](#quick-start) · [Sources et vérification de R4][r4]

![L’écran Agent de la véritable page en anglais, connecté à un Mac simulé avec des sessions d’exemple.](docs/screenshots/03-agent.png)

*L’écran Agent de la véritable page en anglais, connecté à un Mac simulé avec des sessions d’exemple.*

Les [captures](#screenshots) ont été réalisées dans Playwright Chromium sur l’interface de bouclage, à 844×390 pixels CSS. La page affiche USB-C pour cette connexion. Le Wi-Fi est désactivé dans la simulation. La capture n’a utilisé ni téléphone physique, ni saisie système, ni microphone réel.

<a id="quick-start"></a>

## Installer l’hôte Mac

Il faut un Mac Apple Silicon, Node.js 22+ et les outils en ligne de commande de Xcode. Le dossier de validation R4 couvre un Mac M4. Les hôtes Windows, Linux et Mac Intel restent non vérifiés. Récupérez les sources dans le dépôt privé ou ouvrez votre copie existante dans le Terminal. Le premier démarrage compile l’assistant natif. Le clavier de base fonctionne sans paquets npm à l’exécution.

Si les outils en ligne de commande manquent, lancez d’abord `xcode-select --install`.

```sh
git clone https://github.com/lannyyuan/NT9.git
cd NT9
node --version
xcode-select -p
node bin/nt9.mjs doctor
```

Dans macOS, autorisez le terminal qui lance NT9 dans **Réglages Système → Confidentialité et sécurité → Accessibilité**, puis redémarrez l’hôte. Vérifiez les permissions et les bureaux accessibles avec `doctor`. Commencez avec `--dry-run` pour essayer le clavier sans action sur le Mac. Gardez le terminal de l’hôte ouvert.

## Connecter le téléphone

### Android en USB-C

Installez Android Platform-Tools sur le Mac. Activez le débogage USB sur Android, branchez un câble de données et autorisez ce Mac sur le téléphone. Lancez NT9 dans un terminal, puis exécutez `adb reverse` dans un autre. Ouvrez `http://localhost:9909/` dans Chrome sur Android. Rétablissez la redirection après avoir rebranché le câble si nécessaire.

```sh
node bin/nt9.mjs start --usb --dry-run
adb reverse tcp:9909 tcp:9909
```

### Wi-Fi en HTTPS

Utilisez le même réseau local de confiance. Sur iPhone, utilisez Safari, et sur Android, Chrome. Remplacez l’IP d’exemple par l’IPv4 privée du Mac. `ipconfig getifaddr en0` permet de la trouver si le Wi-Fi passe par `en0`. Transférez uniquement `.nt9/tls/nt9-ca.crt` sur le téléphone. Sur Android, installez-le comme certificat d’autorité. Sur iPhone, installez le profil via **Réglages → Général → VPN et gestion de l’appareil**, puis activez la confiance totale dans **Général → Informations → Réglages de confiance des certificats**. Ouvrez l’adresse HTTPS affichée par NT9. Si l’IP change, régénérez le certificat et refaites le jumelage à la nouvelle adresse.

La commande crée le certificat avec OpenSSL sur macOS et laisse l’accès USB actif avec `--usb`.

```sh
MAC_IP=192.168.1.20
node bin/nt9.mjs cert "$MAC_IP"
node bin/nt9.mjs start --lan "$MAC_IP" --usb --dry-run
```

### Bluetooth basse consommation

Ajoutez `--ble` à la commande de démarrage et autorisez Bluetooth sur le Mac si demandé. Chargez la page et jumelez-la d’abord par USB ou HTTPS. Dans un navigateur compatible Web Bluetooth comme Chrome sur Android, ouvrez **Réglages → Connexion → Bluetooth**, sélectionnez NT9 et acceptez l’invite éventuelle. Si NT9 reste introuvable, vérifiez `bluetooth` dans `status`. BLE transporte les commandes et l’audio facultatif. La page se charge par USB ou HTTPS et la version USB mise en cache s’ouvre hors ligne. Si l’USB se coupe, un appareil BLE déjà autorisé peut prendre le relais s’il est disponible. Safari sur iPhone utilise HTTPS. [Détails des connexions][connections]

## Jumeler et démarrer

1. Ouvrez le lien du code QR correspondant à votre connexion, ou saisissez le code de jumelage de 8 caractères sur le téléphone. Tapez `p` dans le terminal de l’hôte pour en générer un. Le code est à usage unique et expire après 120 secondes.
2. Comparez les six chiffres affichés sur le téléphone et le Mac. Tapez `y` dans le terminal si les chiffres concordent, ou `n` pour refuser. Après le jumelage, choisissez la connexion, le micro, le thème et la langue, puis appuyez sur **Commencer**. Gardez le **Micro du Mac** au premier essai.
3. Rouvrez la même adresse dans le même navigateur pour vous reconnecter. L’USB et le HTTPS sont des origines distinctes et peuvent avoir des enregistrements séparés. Une seule page peut piloter l’hôte à la fois. Arrêtez la simulation avant de relancer la commande choisie sans `--dry-run`. Essayez-la dans un document de test.

Dans le terminal, `s` affiche l’état et `q` arrête le service. Pour retirer un téléphone, listez les appareils et remplacez `DEVICE_ID` par chaque identifiant de l’ancienne inscription. `r` révoque toutes les inscriptions. Pour retirer NT9, arrêtez-le, supprimez son dossier d’état local devenu inutile et retirez l’autorité du téléphone ainsi que l’autorisation d’accessibilité si elle était réservée à NT9.

```sh
node bin/nt9.mjs status
node bin/nt9.mjs revoke DEVICE_ID
node bin/nt9.mjs stop
```

## Utiliser les cinq touches

| Touche | Geste et effet |
| --- | --- |
| **Agent** | Touchez la touche pour afficher les colonnes. La case du haut rappelle le prochain terminal récent. Répétez dans les 1,6 s pour parcourir l’historique, ou touchez un projet pour y aller directement. Maintenez la case du haut 500 ms puis relâchez, ou ouvrez **Tout**, pour afficher les emplacements et créer ou restaurer des sessions. Les cases GUI ouvrent les apps de bureau configurées. |
| **Espace** | Touchez puis choisissez un bureau accessible. Deux pressions dans un intervalle de 250 ms ramènent au précédent. La case 9 devient **Retour** si le bureau 9 est absent. Sans raccourcis directs, utilisez les commandes gauche et droite si elles sont disponibles. Activez les raccourcis dans **Clavier → Raccourcis clavier → Mission Control**. |
| **Touche magique** | Ouvre **Navigateur**, **Éditeur** et six phrases. L’activation confirmée d’une app ouvre son pavé tactile avec six commandes. Le navigateur propose précédent, suivant, actualiser, barre d’adresse, nouvel onglet, fermer l’onglet. Les appuis longs correspondants changent d’onglet, forcent l’actualisation, copient l’URL, ouvrent une fenêtre ou restaurent un onglet. L’éditeur propose annuler, tout sélectionner, copier, coller, saut de ligne et enregistrer. |
| **Retour arrière** | Une pression efface un caractère et affiche pendant 10 s la suppression par mot, phrase, ligne ou tout le champ. Utiliser une option relance le délai. Maintenez 500 ms pour entrer ou sortir du pavé tactile. Glissez horizontalement sur la touche pour avancer par caractère ou par mot et verticalement pour avancer par ligne. Les plages disponibles dépendent de l’app active. |
| **Dictée** | En mode `dual` de Doubao, un appui court bascule l’état et un appui de 500 ms permet de parler en maintenant la touche. Relâchez pour arrêter. Aucun raccourci par défaut. Faites correspondre les réglages à l’app de dictée du Mac. |

Sur le pavé tactile, glissez un doigt pour déplacer le pointeur, touchez une ou deux fois pour cliquer. Maintenez environ 350 ms avant de glisser, ou maintenez le second appui, pour faire un glisser. Touchez à deux doigts pour un clic droit et glissez à deux doigts pour défiler. La barre propose Annuler, Clic droit, Coller et Copier. La suppression rapide la remplace temporairement.

**Configuration des agents.** Claude Code, Codex et Pi sont épinglés par défaut. La quatrième colonne peut changer. Installez les CLI voulues et tmux pour lancer ou reprendre les sessions. Utilisez `node bin/nt9.mjs config` pour modifier la configuration de l’hôte. NT9 mémorise les terminaux dont il peut confirmer le focus. Certaines fenêtres ou certains onglets en arrière-plan peuvent rester inaccessibles. [Détails de l’historique][recall]

## Régler les deux langues

- **Interface** suit le choix enregistré par NT9 dans le navigateur du téléphone. Sélectionnez-le au jumelage, dans la configuration initiale ou dans **Réglages → Avancé → Général**. Les langues s’affichent par groupes de trois. L’anglais est la valeur par défaut.
- **Phrases** est un choix indépendant, mémorisé sur l’hôte et réglable dans **Réglages → Avancé → Touches → Six phrases**. L’anglais est aussi la valeur par défaut. L’ordre est Corriger, tester / Avancement / Reçu / D’accord / Revoir / Continuer. Les phrases sont insérées au curseur sur le Mac, sans Retour ni envoi. Un code apparaît si la langue saisie diffère de celle de l’interface. Touchez une phrase dans les réglages pour la modifier sur le Mac. Enregistrez-la vide pour restaurer sa valeur initiale. [Détails des langues][i18n]

Les deux sélecteurs proposent les mêmes 11 langues.

## Configurer la dictée et l’audio

Pour le micro du Mac, réglez `dictate` dans la configuration de l’hôte. Le mode `dual` de Doubao utilise `rightalt+space` et `rightcmd`. Les autres modes Mac sont `toggle` (un raccourci), `startstop` (deux) et `hold` (parler en maintenant uniquement). L’accusé de réception indique que le raccourci a été envoyé. Vérifiez l’enregistrement dans l’app du Mac.

Le **micro du téléphone**, facultatif, requiert un navigateur compatible avec la capture micro et WebCodecs Opus. Pour la dictée en direct, le Mac nécessite libopus, BlackHole 2ch et Doubao en `dual`. Sélectionnez BlackHole 2ch dans Doubao tout en conservant les entrées et sorties système par défaut. Dans **Réglages → Test**, autorisez le micro, effectuez le test de niveau de 5 secondes puis sélectionnez **Téléphone** dans Son. Touchez Dictée pour démarrer ou arrêter, ou maintenez puis relâchez. Gardez la page visible. Une session dure au maximum environ 149 secondes. Pour revenir au micro du Mac, sélectionnez **Mac** et rétablissez la détection automatique dans Doubao. [Configuration et vérification audio][mic]

<a id="screenshots"></a>

## Captures d’écran

<details>
<summary>Afficher le parcours en anglais</summary>

![Écran de jumelage, champ du code vide.](docs/screenshots/01-pairing.png)

*Écran de jumelage, champ du code vide.*

![Installation initiale avec choix du micro, de la langue et du thème.](docs/screenshots/02-setup.png)

*Installation initiale avec choix du micro, de la langue et du thème.*

![Tous les emplacements d’une colonne Codex d’exemple.](docs/screenshots/04-agent-places.png)

*Tous les emplacements d’une colonne Codex d’exemple.*

![Bureaux accessibles et case Retour.](docs/screenshots/05-workspace.png)

*Bureaux accessibles et case Retour.*

![Touche magique avec deux apps et six phrases.](docs/screenshots/06-magic.png)

*Touche magique avec deux apps et six phrases.*

![Suppression rapide après un effacement simulé.](docs/screenshots/07-quick-delete.png)

*Suppression rapide après un effacement simulé.*

![Pavé tactile et ses quatre commandes.](docs/screenshots/08-trackpad.png)

*Pavé tactile et ses quatre commandes.*

![Dictée avec confirmation simulée de l’envoi du raccourci.](docs/screenshots/09-dictate.png)

*Dictée avec confirmation simulée de l’envoi du raccourci.*

![Aperçu des réglages et accès au test du micro.](docs/screenshots/10-settings.png)

*Aperçu des réglages et accès au test du micro.*

![Réglages de connexion avec l’environnement de bouclage actif.](docs/screenshots/11-connections.png)

*Réglages de connexion avec l’environnement de bouclage actif.*

![Langue de l’interface dans Général.](docs/screenshots/12-interface-language.png)

*Langue de l’interface dans Général.*

![Phrases en français avec une interface en anglais.](docs/screenshots/13-phrase-language.png)

*Phrases en français avec une interface en anglais.*

</details>

## Tests et limites

[Le dossier R4][r4] décrit les essais isolés sous Chromium et WebKit, le contrôle de la page USB sur Xiaomi 8 et les essais audio synthétiques. Il cite aussi l’ancienne assertion CLI qui attend neuf cases magiques au lieu des huit actuelles. La validation complète sur iPhone, neuf traductions d’interface, la parole réelle et la reprise de connexion restent à vérifier. Le maintien de l’écran dépend du navigateur et du système. Les cinq touches ne verrouillent pas l’écran. Le téléphone envoie des actions délimitées, avec un canal audio distinct si celui-ci est activé. La clé privée reste dans le navigateur, l’hôte conserve les clés publiques.

```sh
npm ci
npx --no-install playwright-core install chromium webkit
npm test
npm run test:server
node --test --test-concurrency=1 --test-skip-pattern='no clipping or scrolling in any view' test/ui/client.test.mjs test/ui/i18n.test.mjs
node docs/capture-screenshots.mjs
node docs/verify-readmes.mjs
```

Le [script de capture](docs/capture-screenshots.mjs) utilise la page et les doubles de test du dépôt. Le [contrôle de la documentation](docs/verify-readmes.mjs) s’exécute hors ligne. Les commandes de démarrage rapide concernent un vrai Mac. `npm run test:host` et `npm run test:live` peuvent modifier le bureau au premier plan et sont réservés aux essais Mac volontaires. [Ancien guide technique en chinois][history]

## Remerciements et licences

Merci aux responsables de [ws][ws] pour le serveur WebSocket embarqué ([licence MIT][ws-license]) et à [Playwright][playwright] pour les tests navigateur (Apache-2.0, développement uniquement). NT9 utilise Node.js et les frameworks système de macOS. Android Platform-Tools, tmux, les CLI des agents, Doubao, libopus et BlackHole sont des outils ou intégrations facultatifs distincts. [Notes de réutilisation][reuse]

Le dépôt NT9 ne contient aucun fichier de licence globale. Le code embarqué conserve les mentions de l’amont.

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
