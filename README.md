<p align="center">
  <img src="browser-extension/src/icons/icon-128.png" width="96" height="96" alt="Vault Semplice">
</p>

<h1 align="center">Vault Semplice for Chrome</h1>

<p align="center">
  Encrypt texts, images and files with a password, straight from the right-click menu.<br>
  <a href="https://extension.vaultsemplice.com/">extension.vaultsemplice.com</a> ·
  <a href="https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice-extension/releases/latest">Download</a> ·
  <a href="https://documentation.vaultsemplice.com/?guide=chrome-extension">Guide</a> ·
  <a href="README.it.md">Italiano</a>
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-1a73e8">
  <img alt="Chrome 116+" src="https://img.shields.io/badge/Chrome%2C%20Edge%2C%20Brave-116%2B-2b6cb0">
  <img alt="License PolyForm Noncommercial" src="https://img.shields.io/badge/license-PolyForm%20Noncommercial-555">
</p>

The browser extension of [Vault Semplice](https://vaultsemplice.com). It uses the same encryption engine as
the website and the apps, so whatever you encrypt here opens on vaultsemplice.com, in the Windows, macOS, Linux
and Android apps and in the command line tool, and the other way round. Nothing is sent anywhere: encryption
runs inside the extension.

<p align="center">
  <img src="docs/screenshots/home-chiaro-en.png" width="260" alt="Extension window">
  <img src="docs/screenshots/testo-cifrato-en.png" width="260" alt="Encrypted text">
  <img src="docs/screenshots/vault-qr-en.png" width="260" alt="Vault QR">
</p>

## What it does

**From the right-click menu**

| Where you click | Actions |
|---|---|
| Selected text | Encrypt it, decrypt it, turn it into a Vault QR, open it in QR Art Studio |
| An image | Encrypt the image file |
| A link | Encrypt the linked file |

**From the toolbar icon**

- Encrypt a file from your computer into a `.vault` file.
- Encrypt a text into an encrypted text you can paste anywhere.
- Open `.vault` files, encrypted texts and Vault QR codes.
- Create a Vault QR: a QR code whose content (a link, a text, a Wi-Fi network) opens only with the password.

The interface is in English and Italian and follows the browser language.

## Install

**[Add it from the Chrome Web Store](https://chromewebstore.google.com/detail/kabhbjhnpclpbofnfinpjhpegaipgflb)**: one click, and it updates by itself.

To read the code first and install it from the ZIP:

1. Download `vault-semplice-chrome-extension.zip` from the [latest release](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice-extension/releases/latest)
   or from [extension.vaultsemplice.com](https://extension.vaultsemplice.com/) and extract it. You get the folder `vault-semplice-extension`:
   keep it somewhere you will not delete, because Chrome loads the extension from there.
2. Open `chrome://extensions` (in Edge `edge://extensions`).
3. Turn on **Developer mode**, top right.
4. Click **Load unpacked** and choose the folder.
5. Pin it from the puzzle icon next to the address bar.

To update, extract the new zip over the old folder and press the reload button on the extension card.

### Check the download

```powershell
Get-FileHash .\vault-semplice-chrome-extension.zip
```

The result must match the SHA-256 in [`SHA256SUMS`](SHA256SUMS) and on the release page.

## Permissions and privacy

| Permission | Why |
|---|---|
| `contextMenus` | The Vault Semplice entries in the right-click menu. |
| `storage` | Session memory only (`chrome.storage.session`): it carries the selected text from the menu to the window and is emptied as soon as the window reads it. Nothing is written to disk. |
| Access to a site (optional) | Asked only when you encrypt an image or a linked file, and only for that site. You can remove it from `chrome://extensions`. |

- No content scripts: the extension does not read the pages you visit.
- No account, no analytics, no remote code. The only network request is the download of the image or file you chose to encrypt.
- Passwords never leave the extension and are not stored.
- The extension pages run with a strict Content Security Policy: `script-src 'self' 'wasm-unsafe-eval'` (WebAssembly is needed by Argon2id).

The tests in [`tests/extension.test.mjs`](tests/extension.test.mjs) check these rules on every build.

## Encryption

- Password vaults use the Vault Semplice file format 4: Argon2id (64 MiB, 3, 6 or 10 passes for Standard, High and Maximum) and AES-256-GCM.
  The file contains no readable metadata: name, size and dates are encrypted together with the content.
- Encrypted texts are the same format 4 file written as Base64.
- Vault QR codes use the VQR1 format (Argon2id and AES-256-GCM, up to 500 bytes of content).
- Post-quantum and Core Lock files are recognised; the extension asks you to open them on vaultsemplice.com, where private keys stay inside the site's protected worker.

The engine is [`src/engine/vault-engine.mjs`](src/engine/vault-engine.mjs) with [`vault-qr.mjs`](src/engine/vault-qr.mjs), the same files used by the website.
The format specifications are in the main repository: [vault-semplice](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice).

## Build from source

You need Node.js 20 or newer.

```bash
npm ci
npm test
```

`npm test` builds the extension and runs the checks:

- `browser-extension/dist/` is the unpacked extension, ready for **Load unpacked**.
- `download/vault-semplice-chrome-extension.zip` is the published zip.

The build is reproducible: with the same sources and the dependency versions pinned in `package-lock.json`, you get the same zip,
byte for byte, with the same SHA-256 as the release. The last test fails if it does not. The engine worker is bundled with esbuild
and is not minified, so the code that runs in your browser can be read as it is.

## Project structure

```
browser-extension/src/
  manifest.json        Manifest V3
  background.js        right-click menu, opens the extension window
  app.html, app.js     the window: encrypt, decrypt, Vault QR
  app.css              light and dark theme
  engine-worker.js     runs the engine in a Web Worker
  _locales/            English and Italian texts
src/engine/            Vault Semplice engine (shared with the website)
scripts/build-extension.mjs
tests/extension.test.mjs
```

## License

Copyright 2026 Diego Lacarbonara. The code is public so that anyone can check what the extension does, but it is not open source: since version 1.0.1 it is released under the [PolyForm Noncommercial License 1.0.0](LICENSE), with [additional permissions](PERMISSIONS.md): the extension itself is free for everyone, also at work. Putting this code in a product or service that makes money needs a [commercial license](COMMERCIAL.md). Version 1.0.0 was released under the GNU AGPL v3 and keeps it.
