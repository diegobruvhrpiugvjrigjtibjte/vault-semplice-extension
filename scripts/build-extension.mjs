// Builds the Vault Semplice Chrome extension.
//   browser-extension/src/  sources (manifest, pages, locales, icons)
//   browser-extension/dist/ unpacked extension, ready for "Load unpacked"
//   download/vault-semplice-chrome-extension.zip (+ .sha256) published on the website
// The engine is the website's own src/engine/vault-engine.mjs and vault-qr.mjs, bundled into
// engine-worker.js. The zip is reproducible: same sources, same bytes, same SHA-256.
// The same script is in the public repository github.com/diegobruvhrpiugvjrigjtibjte/vault-semplice-extension;
// the last step (SHA-256 printed on the website pages) only runs where those pages exist.
import { build } from 'esbuild';
import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'browser-extension', 'src');
const dist = join(root, 'browser-extension', 'dist');
const zipPath = join(root, 'download', 'vault-semplice-chrome-extension.zip');
const ZIP_FOLDER = 'vault-semplice-extension';
const FIXED_DATE = new Date('2026-12-24T12:00:00Z');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// static files as they are
for (const name of ['manifest.json', 'background.js', 'app.html', 'app.css', 'app.js', '_locales', 'icons']) {
  cpSync(join(src, name), join(dist, name), { recursive: true });
}

// engine worker: readable (not minified), so anyone can check what runs
await build({
  entryPoints: [join(src, 'engine-worker.js')],
  outfile: join(dist, 'engine-worker.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'chrome116',
  legalComments: 'inline',
  logLevel: 'warning',
});

const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

const zip = new JSZip();
for (const file of listFiles(dist)) {
  const name = `${ZIP_FOLDER}/${relative(dist, file).split(sep).join('/')}`;
  zip.file(name, readFileSync(file), { date: FIXED_DATE, createFolders: false });
}
const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 }, platform: 'UNIX' });
if (!existsSync(dirname(zipPath))) mkdirSync(dirname(zipPath), { recursive: true });
const oldSha = existsSync(zipPath + '.sha256') ? readFileSync(zipPath + '.sha256', 'utf8').slice(0, 64) : '';
writeFileSync(zipPath, bytes);
const sha = createHash('sha256').update(bytes).digest('hex');
writeFileSync(zipPath + '.sha256', `${sha}  vault-semplice-chrome-extension.zip\n`);

// the SHA-256 is printed on the site: keep every copy in step with the zip
if (/^[0-9a-f]{64}$/.test(oldSha) && oldSha !== sha) {
  for (const page of ['extension.html', 'index.html', 'documentation-content.js']) {
    const file = join(root, page);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    if (text.includes(oldSha)) { writeFileSync(file, text.split(oldSha).join(sha)); console.log(`SHA-256 aggiornato in ${page}`); }
  }
}

console.log(`estensione ${manifest.version}: ${listFiles(dist).length} file, zip ${(bytes.length / 1024).toFixed(0)} KB, sha256 ${sha}`);
