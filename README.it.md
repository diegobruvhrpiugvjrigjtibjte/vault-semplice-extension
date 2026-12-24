<p align="center">
  <img src="browser-extension/src/icons/icon-128.png" width="96" height="96" alt="Vault Semplice">
</p>

<h1 align="center">Vault Semplice per Chrome</h1>

<p align="center">
  Cifra testi, immagini e file con una password, direttamente dal menu del tasto destro.<br>
  <a href="https://extension.vaultsemplice.com/">extension.vaultsemplice.com</a> ·
  <a href="https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice-extension/releases/latest">Download</a> ·
  <a href="https://documentation.vaultsemplice.com/?guide=chrome-extension">Guida</a> ·
  <a href="README.md">English</a>
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-1a73e8">
  <img alt="Chrome 116+" src="https://img.shields.io/badge/Chrome%2C%20Edge%2C%20Brave-116%2B-2b6cb0">
  <img alt="Licenza PolyForm Noncommercial" src="https://img.shields.io/badge/licenza-PolyForm%20Noncommercial-555">
</p>

L'estensione per il browser di [Vault Semplice](https://vaultsemplice.com). Usa lo stesso motore di cifratura del sito
e delle app, quindi quello che cifri qui si apre su vaultsemplice.com, nelle app per Windows, macOS, Linux e Android e
nello strumento a riga di comando, e viceversa. Non viene inviato nulla: la cifratura avviene dentro l'estensione.

<p align="center">
  <img src="docs/screenshots/home-chiaro-it.png" width="260" alt="Finestra dell'estensione">
  <img src="docs/screenshots/testo-cifrato-it.png" width="260" alt="Testo cifrato">
  <img src="docs/screenshots/vault-qr-it.png" width="260" alt="Vault QR">
</p>

## Cosa fa

**Dal menu del tasto destro**

| Dove fai clic | Azioni |
|---|---|
| Testo selezionato | Cifralo, decifralo, trasformalo in un Vault QR, aprilo in QR Art Studio |
| Un'immagine | Cifra il file dell'immagine |
| Un link | Cifra il file collegato |

**Dall'icona nella barra**

- Cifra un file del computer in un file `.vault`.
- Cifra un testo in un testo cifrato da incollare dove vuoi.
- Apri file `.vault`, testi cifrati e Vault QR.
- Crea un Vault QR: un QR code il cui contenuto (un link, un testo, una rete Wi-Fi) si apre solo con la password.

L'interfaccia è in inglese e in italiano e segue la lingua del browser.

## Installazione

**[Aggiungila dal Chrome Web Store](https://chromewebstore.google.com/detail/kabhbjhnpclpbofnfinpjhpegaipgflb)**: un clic, e si aggiorna da sola.

Per leggere prima il codice e installarla dallo ZIP:

1. Scarica `vault-semplice-chrome-extension.zip` dall'[ultima release](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice-extension/releases/latest)
   o da [extension.vaultsemplice.com](https://extension.vaultsemplice.com/) ed estrailo. Ottieni la cartella `vault-semplice-extension`:
   tienila in un posto che non cancelli, perché Chrome carica l'estensione da lì.
2. Apri `chrome://extensions` (in Edge `edge://extensions`).
3. Attiva la **Modalità sviluppatore**, in alto a destra.
4. Fai clic su **Carica estensione non pacchettizzata** e scegli la cartella.
5. Fissala dall'icona del puzzle accanto alla barra degli indirizzi.

Per aggiornarla estrai il nuovo zip sopra la vecchia cartella e premi il pulsante di ricarica sulla scheda dell'estensione.

### Controlla il download

```powershell
Get-FileHash .\vault-semplice-chrome-extension.zip
```

Il risultato deve corrispondere allo SHA-256 in [`SHA256SUMS`](SHA256SUMS) e nella pagina della release.

## Permessi e privacy

| Permesso | Perché |
|---|---|
| `contextMenus` | Le voci di Vault Semplice nel menu del tasto destro. |
| `storage` | Solo memoria di sessione (`chrome.storage.session`): porta il testo selezionato dal menu alla finestra e si svuota appena la finestra lo legge. Nulla viene scritto sul disco. |
| Accesso a un sito (facoltativo) | Chiesto solo quando cifri un'immagine o un file collegato, e solo per quel sito. Puoi toglierlo da `chrome://extensions`. |

- Nessuno script nelle pagine: l'estensione non legge le pagine che visiti.
- Nessun account, nessuna statistica, nessun codice remoto. L'unica richiesta di rete è lo scaricamento dell'immagine o del file che hai scelto di cifrare.
- Le password non escono mai dall'estensione e non vengono salvate.
- Le pagine dell'estensione hanno una Content Security Policy rigida: `script-src 'self' 'wasm-unsafe-eval'` (WebAssembly serve ad Argon2id).

Le prove in [`tests/extension.test.mjs`](tests/extension.test.mjs) controllano queste regole a ogni build.

## Cifratura

- I vault con password usano il formato 4 di Vault Semplice: Argon2id (64 MiB, 3, 6 o 10 passaggi per Standard, Alta e Massima) e AES-256-GCM.
  Il file non contiene dati leggibili: nome, dimensione e date sono cifrati insieme al contenuto.
- I testi cifrati sono lo stesso file in formato 4 scritto in Base64.
- I Vault QR usano il formato VQR1 (Argon2id e AES-256-GCM, fino a 500 byte di contenuto).
- I file post-quantum e Core Lock vengono riconosciuti; l'estensione ti chiede di aprirli su vaultsemplice.com, dove le chiavi private restano nel worker protetto del sito.

Il motore è [`src/engine/vault-engine.mjs`](src/engine/vault-engine.mjs) con [`vault-qr.mjs`](src/engine/vault-qr.mjs), gli stessi file usati dal sito.
Le specifiche dei formati sono nel repository principale: [vault-semplice](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice).

## Compilare dai sorgenti

Serve Node.js 20 o più recente.

```bash
npm ci
npm test
```

`npm test` compila l'estensione e lancia i controlli:

- `browser-extension/dist/` è l'estensione non pacchettizzata, pronta per **Carica estensione non pacchettizzata**.
- `download/vault-semplice-chrome-extension.zip` è lo zip pubblicato.

La build è riproducibile: con gli stessi sorgenti e le versioni delle dipendenze fissate in `package-lock.json` si ottiene lo stesso zip,
byte per byte, con lo stesso SHA-256 della release. Se non succede, l'ultima prova fallisce. Il worker del motore è unito con esbuild
e non è offuscato, quindi il codice che gira nel browser si può leggere così com'è.

## Struttura

```
browser-extension/src/
  manifest.json        Manifest V3
  background.js        menu del tasto destro, apre la finestra dell'estensione
  app.html, app.js     la finestra: cifra, decifra, Vault QR
  app.css              tema chiaro e scuro
  engine-worker.js     fa girare il motore in un Web Worker
  _locales/            testi in inglese e italiano
src/engine/            motore di Vault Semplice (comune con il sito)
scripts/build-extension.mjs
tests/extension.test.mjs
```

## Licenza

Copyright 2026 Diego Lacarbonara. Il codice è pubblico perché chiunque possa controllare cosa fa l'estensione, ma non è open source: dalla versione 1.0.1 è distribuita con la [licenza PolyForm Noncommercial 1.0.0](LICENSE), con [permessi aggiuntivi](PERMISSIONS.md): l'estensione è gratis per tutti, anche per lavoro. Per mettere questo codice in un prodotto o servizio che fa guadagnare serve una [licenza commerciale](COMMERCIAL.md). La 1.0.0 è stata rilasciata con la GNU AGPL v3 e la mantiene.
