// Checks on the extension sources and on the built zip. `npm test` builds first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import JSZip from 'jszip';

const SRC = 'browser-extension/src/';
const ZIP = 'download/vault-semplice-chrome-extension.zip';
const read = (p) => readFileSync(p, 'utf8');
const manifest = JSON.parse(read(SRC + 'manifest.json'));
const en = JSON.parse(read(SRC + '_locales/en/messages.json'));
const it = JSON.parse(read(SRC + '_locales/it/messages.json'));

test('manifest: MV3, minimal permissions, strict CSP', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual([...manifest.permissions].sort(), ['contextMenus', 'storage']);
  assert.deepEqual(manifest.optional_host_permissions, ['<all_urls>']);
  assert.equal(manifest.host_permissions, undefined, 'no fixed host permission');
  assert.equal(manifest.content_scripts, undefined, 'the extension does not read pages');
  assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'");
  assert.equal(manifest.default_locale, 'en');
  for (const size of ['16', '32', '48', '128']) assert.ok(existsSync(SRC + manifest.icons[size]), `icon ${size}`);
});

test('texts: same keys in English and Italian, every key used exists, no emoji', () => {
  assert.deepEqual(Object.keys(it).sort(), Object.keys(en).sort());
  const code = ['manifest.json', 'background.js', 'app.html', 'app.js'].map((f) => read(SRC + f)).join('\n');
  const used = new Set();
  for (const m of code.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) used.add(m[1]);
  for (const m of code.matchAll(/data-i18n(?:-placeholder|-title|-aria-label)?="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
  for (const m of code.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) used.add(m[1]);
  for (const m of code.matchAll(/'((?:menu|err|pw)[A-Z][A-Za-z]+)'/g)) used.add(m[1]);
  for (const view of ['encrypt_file', 'encrypt_text', 'decrypt', 'vault_qr']) used.add('title_' + view);
  assert.deepEqual([...used].filter((k) => !en[k]), []);
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const [k, v] of Object.entries({ ...en, ...it })) assert.ok(!emoji.test(v.message), `emoji in ${k}`);
  assert.ok(en.extDescription.message.length <= 132 && it.extDescription.message.length <= 132);
});

test('no network in the extension except the image or file the user chooses', () => {
  const code = ['background.js', 'app.js', 'engine-worker.js'].map((f) => read(SRC + f)).join('\n');
  const hosts = new Set([...code.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()));
  for (const h of hosts) assert.match(h, /(^|\.)vaultsemplice\.com$/, `unexpected address ${h}`);
  assert.equal((code.match(/\bfetch\(/g) || []).length, 1, 'only one fetch (the chosen image or file)');
  assert.ok(!/storage\.local|localStorage/.test(code), 'nothing is kept on disk');
  assert.ok(!/\beval\(|new Function\(/.test(code));
});

test('the zip is the published one (same SHA-256 as SHA256SUMS)', async () => {
  const bytes = readFileSync(ZIP);
  const sha = createHash('sha256').update(bytes).digest('hex');
  const published = read('SHA256SUMS').match(/^([0-9a-f]{64}) {2}vault-semplice-chrome-extension\.zip$/m);
  assert.ok(published, 'SHA256SUMS lists the zip');
  assert.equal(sha, published[1], 'rebuilt zip differs from the published one: check Node, npm ci and line endings');
  const zip = await JSZip.loadAsync(bytes);
  const zipped = JSON.parse(await zip.file('vault-semplice-extension/manifest.json').async('string'));
  assert.deepEqual(zipped, manifest);
});
