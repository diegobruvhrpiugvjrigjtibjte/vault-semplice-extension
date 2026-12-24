// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Runs the Vault Semplice engine (the same file used by the website, the CLI and the desktop app)
// off the main thread, so Argon2id never freezes the window. Bundled by scripts/build-extension.mjs.
import { encryptPasswordVault, decryptPasswordVault, detect, normalizeLevel, wipe } from '../../src/engine/vault-engine.mjs';
import { seal, open, link, classify, qrMatrix, MAX_BYTES } from '../../src/engine/vault-qr.mjs';

// QR modules packed one byte each (0/1), so the page can draw them on a canvas.
function packMatrix(text) {
  const m = qrMatrix(text);
  const cells = new Uint8Array(m.size * m.size);
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) cells[r * m.size + c] = m.dark(r, c) ? 1 : 0;
  return { size: m.size, cells };
}

const OPS = {
  async encrypt({ bytes, name, type, password, level }) {
    const input = new Uint8Array(bytes);
    try {
      const vault = await encryptPasswordVault(input, { name, type }, password, { securityLevel: normalizeLevel(level) });
      return { result: { vault }, transfer: [vault.buffer] };
    } finally { wipe(input); }
  },

  async decrypt({ input, password }) {
    const data = typeof input === 'string' ? input : new Uint8Array(input);
    const { kind } = detect(data);
    if (kind === 'post-quantum' || kind === 'core-lock' || kind === 'core-recap') throw Object.assign(new Error(kind), { code: 'needsSite' });
    if (kind === 'public-key' || kind === 'private-key') throw Object.assign(new Error(kind), { code: 'isKey' });
    if (kind === 'unknown') throw Object.assign(new Error(kind), { code: 'notVault' });
    const out = await decryptPasswordVault(data, password);
    const bytes = out.bytes.slice();
    wipe(out.bytes);
    return {
      result: { bytes, name: out.meta?.fileName || 'file', type: out.meta?.mimeType || 'application/octet-stream' },
      transfer: [bytes.buffer],
    };
  },

  async vqrSeal({ content, password }) {
    const code = await seal(content, password);
    const url = link(code);
    return { result: { code, url, matrix: packMatrix(url), maxBytes: MAX_BYTES } };
  },

  async vqrOpen({ input, password }) {
    const text = await open(input, password);
    return { result: { text, info: classify(text) } };
  },
};

self.onmessage = async (event) => {
  const { id, op, args } = event.data || {};
  try {
    if (!Object.prototype.hasOwnProperty.call(OPS, op)) throw Object.assign(new Error('op'), { code: 'invalid' });
    const { result, transfer = [] } = await OPS[op](args || {});
    self.postMessage({ id, ok: true, result }, transfer);
  } catch (error) {
    self.postMessage({ id, ok: false, code: error?.code || 'unknown' });
  }
};
