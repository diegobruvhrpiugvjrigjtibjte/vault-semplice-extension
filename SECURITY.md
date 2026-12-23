# Security

## Reporting a problem

Write to **info@vaultsemplice.com** with the subject "Security". Please do not open a public issue.

Useful things to include: what an attacker could do, the steps that show it, the extension version, and the browser and its version. Do not send real files or passwords: create sample vaults instead.

## In scope

- the extension code in `browser-extension/src/` (menu, window, permissions, handling of the selected text and of downloaded images)
- the engine in `src/engine/` as used by the extension (format 4 password vaults, encrypted texts, Vault QR)
- the build in `scripts/build-extension.mjs` and the published zip

The engine and the file formats are shared with the website and the apps; their limits are described in the main repository, [vault-semplice](https://github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice).
