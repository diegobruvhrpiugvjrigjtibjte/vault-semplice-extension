// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Vault Semplice extension: right-click menu. It never encrypts anything itself: it hands the
// selection to the extension window (app.html) through chrome.storage.session (memory only) and
// opens that window. No network, no page access.

const MENU = [
  { id: 'vs-root', contexts: ['selection', 'image', 'link', 'page'] },
  { id: 'encrypt-text', parentId: 'vs-root', contexts: ['selection'] },
  { id: 'decrypt-text', parentId: 'vs-root', contexts: ['selection'] },
  { id: 'vault-qr', parentId: 'vs-root', contexts: ['selection', 'link', 'page'] },
  { id: 'qr-art', parentId: 'vs-root', contexts: ['selection', 'link', 'page'] },
  { id: 'encrypt-image', parentId: 'vs-root', contexts: ['image'] },
  { id: 'encrypt-link', parentId: 'vs-root', contexts: ['link'] },
];

const TITLES = {
  'vs-root': 'menuRoot',
  'encrypt-text': 'menuEncryptText',
  'decrypt-text': 'menuDecryptText',
  'vault-qr': 'menuVaultQr',
  'qr-art': 'menuQrArt',
  'encrypt-image': 'menuEncryptImage',
  'encrypt-link': 'menuEncryptLink',
};

const QR_ART_URL = 'https://qr-art-studio.vaultsemplice.com/?studio';
const MAX_SELECTION = 100000;

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    for (const item of MENU) {
      chrome.contextMenus.create({
        id: item.id,
        parentId: item.parentId,
        contexts: item.contexts,
        title: chrome.i18n.getMessage(TITLES[item.id]) || item.id,
      });
    }
  });
}

chrome.runtime.onInstalled.addListener(createMenus);
chrome.runtime.onStartup.addListener(createMenus);

// The text the menu acts on: the selection, else the link, else the page address.
function subjectOf(info) {
  if (info.selectionText) return String(info.selectionText).slice(0, MAX_SELECTION);
  if (info.linkUrl) return info.linkUrl;
  return info.pageUrl || '';
}

const JOB_MAX_AGE = 10 * 60 * 1000;

// A window closed before it loaded leaves its job behind: drop the ones older than 10 minutes.
async function dropOldJobs() {
  const all = await chrome.storage.session.get(null);
  const old = Object.keys(all).filter((k) => k.startsWith('job:') && !(Date.now() - (all[k]?.at || 0) < JOB_MAX_AGE));
  if (old.length) await chrome.storage.session.remove(old);
}

async function openJob(job) {
  await dropOldJobs();
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ ['job:' + id]: { ...job, at: Date.now() } });
  await chrome.windows.create({
    url: chrome.runtime.getURL('app.html?job=' + encodeURIComponent(id)),
    type: 'popup',
    width: 460,
    height: 720,
    focused: true,
  });
}

chrome.contextMenus.onClicked.addListener((info) => {
  switch (info.menuItemId) {
    case 'encrypt-text':
      openJob({ view: 'encrypt-text', text: subjectOf(info) });
      break;
    case 'decrypt-text':
      openJob({ view: 'decrypt', text: subjectOf(info) });
      break;
    case 'vault-qr':
      openJob({ view: 'vault-qr', text: subjectOf(info) });
      break;
    case 'qr-art': {
      // the text goes after "#": it stays in the browser and never reaches the server
      const text = subjectOf(info).slice(0, 2000);
      chrome.tabs.create({ url: QR_ART_URL + '#text=' + encodeURIComponent(text) });
      break;
    }
    case 'encrypt-image':
      openJob({ view: 'encrypt-url', url: info.srcUrl || '', page: info.pageUrl || '' });
      break;
    case 'encrypt-link':
      openJob({ view: 'encrypt-url', url: info.linkUrl || '', page: info.pageUrl || '' });
      break;
    default:
      break;
  }
});
