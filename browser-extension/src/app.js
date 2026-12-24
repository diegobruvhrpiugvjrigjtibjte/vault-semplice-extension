// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Vault Semplice extension window: the toolbar popup (app.html?popup=1) and the window opened by the
// right-click menu (app.html?job=<id>) or by the popup for file actions (app.html?view=<view>).
// Everything happens on this device: the engine runs in engine-worker.js, nothing is sent anywhere.
(() => {
  'use strict';

  const MIN_PASSWORD = 10;
  const MAX_FILE = 1024 * 1024 * 1024;
  const MAX_TEXT_PREVIEW = 2 * 1024 * 1024;
  const QR_MAX_BYTES = 500;
  const JOB_MAX_AGE = 10 * 60 * 1000;

  const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const params = new URLSearchParams(location.search);
  const isPopup = params.has('popup');

  // ---------------------------------------------------------------- text

  function applyI18n(root = document) {
    for (const el of $$('[data-i18n]', root)) el.textContent = t(el.dataset.i18n);
    for (const el of $$('[data-i18n-placeholder]', root)) el.placeholder = t(el.dataset.i18nPlaceholder);
    for (const el of $$('[data-i18n-title]', root)) el.title = t(el.dataset.i18nTitle);
    for (const el of $$('[data-i18n-aria-label]', root)) el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  }
  document.documentElement.lang = (chrome.i18n.getUILanguage() || 'en').toLowerCase().startsWith('it') ? 'it' : 'en';
  if (isPopup) document.body.classList.add('is-popup');

  const ERRORS = {
    auth: 'errWrongPassword', wrong_password: 'errWrongPassword',
    needsSite: 'errNeedsSite', isKey: 'errIsKey',
    notVault: 'errNotVault', invalid: 'errNotVault', not_vault_qr: 'errNotVault', damaged: 'errNotVault',
    unsupported: 'errUnsupported', tooLarge: 'errTooLarge',
    expired: 'errExpired', expiry: 'errExpired', maxOpens: 'errMaxOpens',
    too_long: 'errQrTooLong', short_password: 'errPasswordShort', weakPassword: 'errPasswordShort',
    empty: 'errEmpty', bad_content: 'errQrBadContent',
  };
  const errorText = (code) => t(ERRORS[code] || 'errUnknown');

  function setStatus(form, text, kind = '') {
    const el = $('.status', form);
    el.textContent = text || '';
    el.dataset.kind = kind;
  }

  // ---------------------------------------------------------------- engine worker

  let worker = null;
  let seq = 0;
  const pending = new Map();
  function run(op, args, transfer = []) {
    if (!worker) {
      worker = new Worker('engine-worker.js');
      worker.onmessage = ({ data }) => {
        const job = pending.get(data.id);
        if (!job) return;
        pending.delete(data.id);
        if (data.ok) job.resolve(data.result);
        else job.reject(Object.assign(new Error(data.code), { code: data.code }));
      };
      worker.onerror = () => {
        for (const job of pending.values()) job.reject(Object.assign(new Error('worker'), { code: 'unknown' }));
        pending.clear();
        worker = null;
      };
    }
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, op, args }, transfer);
    });
  }

  // ---------------------------------------------------------------- helpers

  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  const safeName = (name, fallback) => (String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^\.+/, '').trim().slice(0, 150) || fallback);
  const formatSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  // A format 4 vault written as base64, 76 characters a line: the website and every app open it.
  const armor = (bytes) => toBase64(bytes).replace(/(.{76})/g, '$1\n');

  const urls = new Set();
  function setDownload(a, bytes, name, type, autoClick = true) {
    if (a.href && a.href.startsWith('blob:')) { URL.revokeObjectURL(a.href); urls.delete(a.href); }
    const url = URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' }));
    urls.add(url);
    a.href = url;
    a.download = name;
    if (autoClick) a.click();
  }
  window.addEventListener('pagehide', () => { for (const u of urls) URL.revokeObjectURL(u); });

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      const label = button.textContent;
      button.textContent = t('copied');
      setTimeout(() => { button.textContent = label; }, 1600);
    } catch {
      button.textContent = t('copyFailed');
    }
  }

  function openWindow(view) {
    chrome.windows.create({ url: chrome.runtime.getURL('app.html?view=' + encodeURIComponent(view)), type: 'popup', width: 460, height: 720, focused: true });
    window.close();
  }

  // ---------------------------------------------------------------- password fields

  function strength(pw) {
    if (!pw) return 0;
    let classes = 0;
    if (/[a-z]/.test(pw)) classes++;
    if (/[A-Z]/.test(pw)) classes++;
    if (/[0-9]/.test(pw)) classes++;
    if (/[^A-Za-z0-9]/.test(pw)) classes++;
    if (pw.length < MIN_PASSWORD) return 1;
    if (/^(.)\1+$/.test(pw)) return 1;
    if (pw.length >= 16 && classes >= 3) return 4;
    if (pw.length >= 14 || classes >= 3) return 3;
    return 2;
  }

  function passwordField(container, { level = true } = {}) {
    container.append($('#pwTemplate').content.cloneNode(true));
    applyI18n(container);
    const one = $('.pw__one', container);
    const two = $('.pw__two', container);
    const select = $('.pw__level', container);
    const meter = $('.meter span', container);
    const hint = $('.pw__hint', container);
    if (!level) select.closest('.field').hidden = true;
    const update = () => {
      const s = strength(one.value);
      meter.style.width = `${s * 25}%`;
      meter.dataset.level = String(s);
      hint.textContent = !one.value ? t('passwordRule') : t(['passwordRule', 'pwWeak', 'pwFair', 'pwGood', 'pwStrong'][s]);
    };
    one.addEventListener('input', update);
    update();
    $('.pw__eye', container).addEventListener('click', () => {
      const show = one.type === 'password';
      one.type = two.type = show ? 'text' : 'password';
    });
    return {
      check() {
        if (one.value.length < MIN_PASSWORD) return 'errPasswordShort';
        if (one.value !== two.value) return 'errPasswordMismatch';
        return null;
      },
      value: () => one.value,
      level: () => select.value,
      clear() { one.value = ''; two.value = ''; one.type = two.type = 'password'; update(); },
      focus: () => one.focus(),
    };
  }

  for (const eye of $$('[data-eye]')) {
    eye.addEventListener('click', () => {
      const input = document.getElementById(eye.dataset.eye);
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  }

  // ---------------------------------------------------------------- views

  const back = $('#back');
  const viewTitle = $('#viewTitle');
  let current = 'home';
  const resetters = {};

  function show(view) {
    if (isPopup && view === 'encrypt-file') { openWindow(view); return; }
    current = view;
    for (const section of $$('.view')) section.hidden = section.dataset.view !== view;
    back.hidden = view === 'home';
    viewTitle.textContent = t(view === 'home' ? 'tagline' : 'title_' + view.replace(/-/g, '_'));
    const first = $(`.view[data-view="${view}"] textarea:not([readonly]), .view[data-view="${view}"] input:not([type="file"])`);
    if (first && !isPopup) setTimeout(() => first.focus(), 0);
  }
  back.addEventListener('click', () => { resetters[current]?.(); show('home'); });
  for (const btn of $$('[data-go]')) btn.addEventListener('click', () => show(btn.dataset.go));

  function busy(form, on) {
    for (const el of $$('button, input, textarea, select', form)) el.disabled = on;
    form.classList.toggle('is-busy', on);
  }

  // ---------------------------------------------------------------- encrypt a file (and images / linked files)

  const fileForm = $('#fileForm');
  const filePw = passwordField($('[data-pw="file"]', fileForm));
  const fileState = { bytes: null, name: '', type: '' };

  function setFile(bytes, name, type) {
    fileState.bytes = bytes;
    fileState.name = name;
    fileState.type = type || 'application/octet-stream';
    $('#fileName').textContent = bytes ? `${name} · ${formatSize(bytes.length)}` : t('chooseFile');
    $('#fileDrop').classList.toggle('has-file', !!bytes);
  }

  $('#fileInput').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE) { setFile(null); setStatus(fileForm, errorText('tooLarge'), 'error'); return; }
    setStatus(fileForm, t('reading'));
    setFile(new Uint8Array(await file.arrayBuffer()), file.name, file.type);
    setStatus(fileForm, '');
  });

  fileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!fileState.bytes) { setStatus(fileForm, t('errNoFile'), 'error'); return; }
    const problem = filePw.check();
    if (problem) { setStatus(fileForm, t(problem), 'error'); filePw.focus(); return; }
    busy(fileForm, true);
    setStatus(fileForm, t('working'), 'busy');
    try {
      const bytes = fileState.bytes;
      const { vault } = await run('encrypt', { bytes: bytes.buffer, name: fileState.name, type: fileState.type, password: filePw.value(), level: filePw.level() }, [bytes.buffer]);
      const outName = safeName(fileState.name, 'file') + '.vault';
      fileForm.hidden = true;
      $('#fileResult').hidden = false;
      setDownload($('#fileDownload'), vault, outName, 'application/octet-stream');
      setStatus(fileForm, '');
    } catch (error) {
      setStatus(fileForm, errorText(error.code), 'error');
    } finally {
      filePw.clear();
      setFile(null);
      $('#fileInput').value = '';
      busy(fileForm, false);
    }
  });

  resetters['encrypt-file'] = () => {
    fileForm.hidden = false;
    $('#fileResult').hidden = true;
    filePw.clear();
    setFile(null);
    $('#fileInput').value = '';
    $('#urlSource').hidden = true;
    $('#fileDrop').hidden = false;
    setStatus(fileForm, '');
  };

  // Image or linked file from the right-click menu: needs the user's OK for that site only.
  async function loadFromUrl(url) {
    resetters['encrypt-file']();
    $('#urlSource').hidden = false;
    $('#fileDrop').hidden = true;
    $('#urlText').textContent = url.length > 160 ? url.slice(0, 157) + '...' : url;
    const state = $('#urlState');
    const perm = $('#urlPermission');
    perm.hidden = true;

    let parsed;
    try { parsed = new URL(url); } catch { state.textContent = t('urlInvalid'); return; }
    if (parsed.protocol === 'blob:') { state.textContent = t('urlBlob'); return; }
    if (!['http:', 'https:', 'data:'].includes(parsed.protocol)) { state.textContent = t('urlInvalid'); return; }

    const fetchIt = async () => {
      perm.hidden = true;
      state.textContent = t('downloading');
      try {
        const response = await fetch(url, { credentials: 'include', cache: 'force-cache' });
        if (!response.ok) throw new Error(String(response.status));
        const length = Number(response.headers.get('content-length') || 0);
        if (length > MAX_FILE) { state.textContent = errorText('tooLarge'); return; }
        const blob = await response.blob();
        if (blob.size > MAX_FILE) { state.textContent = errorText('tooLarge'); return; }
        const name = nameFromUrl(parsed, blob.type);
        setFile(new Uint8Array(await blob.arrayBuffer()), name, blob.type);
        state.textContent = t('downloaded', [name, formatSize(blob.size)]);
        filePw.focus();
      } catch {
        state.textContent = t('downloadFailed');
      }
    };

    if (parsed.protocol === 'data:') { await fetchIt(); return; }
    const pattern = parsed.origin + '/*';
    if (await chrome.permissions.contains({ origins: [pattern] })) { await fetchIt(); return; }
    $('#urlPermissionText').textContent = t('allowAccessText', [parsed.host]);
    perm.hidden = false;
    state.textContent = '';
    $('#urlAllow').onclick = async () => {
      const granted = await chrome.permissions.request({ origins: [pattern] });
      if (granted) await fetchIt();
      else state.textContent = t('accessDenied');
    };
  }

  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'application/pdf': 'pdf' };
  function nameFromUrl(parsed, type) {
    let base = 'image';
    if (parsed.protocol !== 'data:') {
      let last = parsed.pathname.split('/').filter(Boolean).pop() || '';
      try { last = decodeURIComponent(last); } catch { /* a stray % in the address: keep it as it is */ }
      if (last) base = last;
    }
    base = safeName(base, 'file');
    if (!/\.[a-z0-9]{2,5}$/i.test(base) && EXT[type]) base += '.' + EXT[type];
    return base;
  }

  // ---------------------------------------------------------------- encrypt a text

  const textForm = $('#textForm');
  const textPw = passwordField($('[data-pw="text"]', textForm));
  textForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = $('#textInput').value;
    if (!text.trim()) { setStatus(textForm, t('errEmpty'), 'error'); return; }
    const problem = textPw.check();
    if (problem) { setStatus(textForm, t(problem), 'error'); textPw.focus(); return; }
    busy(textForm, true);
    setStatus(textForm, t('working'), 'busy');
    try {
      const bytes = new TextEncoder().encode(text);
      const base = `${t('textFileName')}-${stamp()}`;
      const { vault } = await run('encrypt', { bytes: bytes.buffer, name: base + '.txt', type: 'text/plain', password: textPw.value(), level: textPw.level() }, [bytes.buffer]);
      $('#textOutput').value = armor(vault);
      setDownload($('#textSave'), vault, base + '.vault', 'application/octet-stream', false);
      $('#textInput').value = '';
      textForm.hidden = true;
      $('#textResult').hidden = false;
      setStatus(textForm, '');
    } catch (error) {
      setStatus(textForm, errorText(error.code), 'error');
    } finally {
      textPw.clear();
      busy(textForm, false);
    }
  });
  $('#textCopy').addEventListener('click', (e) => copyText($('#textOutput').value, e.currentTarget));
  resetters['encrypt-text'] = () => {
    textForm.hidden = false;
    $('#textResult').hidden = true;
    $('#textInput').value = '';
    $('#textOutput').value = '';
    textPw.clear();
    setStatus(textForm, '');
  };

  // ---------------------------------------------------------------- open / decrypt

  const openForm = $('#openForm');
  let openTab = 'text';
  let openFileBytes = null;
  function setOpenTab(tab) {
    if (tab === 'file' && isPopup) { openWindow('decrypt-file'); return; }
    openTab = tab;
    for (const b of $$('[data-open-tab]')) {
      b.classList.toggle('is-active', b.dataset.openTab === tab);
      b.setAttribute('aria-selected', String(b.dataset.openTab === tab));
    }
    for (const p of $$('[data-open-pane]')) p.hidden = p.dataset.openPane !== tab;
  }
  for (const b of $$('[data-open-tab]')) b.addEventListener('click', () => setOpenTab(b.dataset.openTab));

  $('#openFile').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    openFileBytes = null;
    if (!file) return;
    if (file.size > MAX_FILE + 4096 * 1024) { setStatus(openForm, errorText('tooLarge'), 'error'); return; }
    openFileBytes = new Uint8Array(await file.arrayBuffer());
    $('#openFileName').textContent = `${file.name} · ${formatSize(file.size)}`;
    setStatus(openForm, '');
  });

  // A Vault QR code (link, bare code or .vaultqr file) rather than a .vault?
  function vaultQrText(bytesOrText) {
    if (typeof bytesOrText === 'string') return bytesOrText.includes('VQR1.') ? bytesOrText : null;
    if (bytesOrText.length > 8192) return null;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytesOrText);
      return text.includes('VQR1.') ? text : null;
    } catch { return null; }
  }

  function hideOpenBoxes() {
    for (const id of ['openTextBox', 'openLinkBox', 'openWifiBox', 'openFileBox']) $('#' + id).hidden = true;
  }

  openForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = $('#openPassword').value;
    let input;
    if (openTab === 'text') {
      input = $('#openText').value.trim();
      if (!input) { setStatus(openForm, t('errEmpty'), 'error'); return; }
    } else {
      if (!openFileBytes) { setStatus(openForm, t('errNoFile'), 'error'); return; }
      input = openFileBytes;
    }
    if (!password) { setStatus(openForm, t('errNoPassword'), 'error'); $('#openPassword').focus(); return; }
    busy(openForm, true);
    setStatus(openForm, t('opening'), 'busy');
    hideOpenBoxes();
    try {
      const qrText = vaultQrText(input);
      if (qrText) {
        const { text, info } = await run('vqrOpen', { input: qrText, password });
        showQrContent(text, info);
      } else {
        // a copy goes to the worker, so a wrong password does not force choosing the file again
        const copy = typeof input === 'string' ? input : input.slice().buffer;
        const out = await run('decrypt', { input: copy, password }, typeof copy === 'string' ? [] : [copy]);
        openFileBytes = null;
        showVaultContent(out);
      }
      openForm.hidden = true;
      $('#openResult').hidden = false;
      setStatus(openForm, '');
      $('#openPassword').value = '';
    } catch (error) {
      setStatus(openForm, errorText(error.code), 'error');
    } finally {
      busy(openForm, false);
    }
  });

  function showVaultContent({ bytes, name, type }) {
    const fileName = safeName(name, 'file');
    $('#openFileOut').textContent = `${fileName} · ${formatSize(bytes.length)}`;
    $('#openFileBox').hidden = false;
    setDownload($('#openDownload'), bytes, fileName, type, false);
    if (/^text\//.test(type) && bytes.length <= MAX_TEXT_PREVIEW) {
      try {
        $('#openOutput').value = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        $('#openTextBox').hidden = false;
      } catch { /* not UTF-8: download only */ }
    }
  }

  function showQrContent(text, info) {
    if (info.kind === 'link') {
      $('#openLinkUrl').textContent = info.url;
      $('#openLinkGo').href = info.url;
      $('#openLinkWarn').textContent = info.secure ? t('linkHost', [info.host]) : t('linkNotSecure', [info.host]);
      $('#openLinkCopy').onclick = (e) => copyText(info.url, e.currentTarget);
      $('#openLinkBox').hidden = false;
    } else if (info.kind === 'wifi') {
      $('#openWifiSsid').textContent = info.ssid;
      $('#openWifiPass').textContent = info.password;
      $('#openWifiCopy').onclick = (e) => copyText(info.password, e.currentTarget);
      $('#openWifiBox').hidden = false;
    } else {
      $('#openOutput').value = text;
      $('#openTextBox').hidden = false;
    }
  }
  $('#openCopy').addEventListener('click', (e) => copyText($('#openOutput').value, e.currentTarget));

  resetters.decrypt = () => {
    openForm.hidden = false;
    $('#openResult').hidden = true;
    hideOpenBoxes();
    $('#openText').value = '';
    $('#openOutput').value = '';
    $('#openPassword').value = '';
    $('#openFile').value = '';
    $('#openFileName').textContent = t('chooseVault');
    openFileBytes = null;
    setStatus(openForm, '');
  };

  // ---------------------------------------------------------------- Vault QR

  const qrForm = $('#qrForm');
  const qrPw = passwordField($('[data-pw="qr"]', qrForm), { level: false });
  const qrInput = $('#qrInput');
  const qrCount = $('#qrCount');
  const updateCount = () => {
    const n = new TextEncoder().encode(qrInput.value).length;
    qrCount.textContent = `${n} / ${QR_MAX_BYTES}`;
    qrCount.dataset.over = String(n > QR_MAX_BYTES);
  };
  qrInput.addEventListener('input', updateCount);
  updateCount();

  function drawQr(matrix) {
    const canvas = $('#qrCanvas');
    const quiet = 4;
    const scale = 10;
    const total = (matrix.size + quiet * 2) * scale;
    canvas.width = total;
    canvas.height = total;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (matrix.cells[r * matrix.size + c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
    return canvas;
  }

  qrForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const content = qrInput.value.trim();
    if (!content) { setStatus(qrForm, t('errEmpty'), 'error'); return; }
    if (new TextEncoder().encode(content).length > QR_MAX_BYTES) { setStatus(qrForm, t('errQrTooLong'), 'error'); return; }
    const problem = qrPw.check();
    if (problem) { setStatus(qrForm, t(problem), 'error'); qrPw.focus(); return; }
    busy(qrForm, true);
    setStatus(qrForm, t('working'), 'busy');
    try {
      const { url, matrix } = await run('vqrSeal', { content, password: qrPw.value() });
      const canvas = drawQr(matrix);
      const a = $('#qrDownload');
      a.href = canvas.toDataURL('image/png');
      a.download = `vault-qr-${stamp()}.png`;
      $('#qrCopy').onclick = (e) => copyText(url, e.currentTarget);
      qrInput.value = '';
      updateCount();
      qrForm.hidden = true;
      $('#qrResult').hidden = false;
      setStatus(qrForm, '');
    } catch (error) {
      setStatus(qrForm, errorText(error.code), 'error');
    } finally {
      qrPw.clear();
      busy(qrForm, false);
    }
  });
  resetters['vault-qr'] = () => {
    qrForm.hidden = false;
    $('#qrResult').hidden = true;
    qrInput.value = '';
    updateCount();
    qrPw.clear();
    setStatus(qrForm, '');
  };

  for (const btn of $$('[data-again]')) btn.addEventListener('click', () => resetters[current]?.());

  // ---------------------------------------------------------------- start

  async function start() {
    applyI18n();
    const jobId = params.get('job');
    const view = params.get('view');
    if (jobId) {
      const key = 'job:' + jobId;
      let job = null;
      try {
        const got = await chrome.storage.session.get(key);
        job = got[key] || null;
        await chrome.storage.session.remove(key);
      } catch { job = null; }
      if (job && Date.now() - job.at < JOB_MAX_AGE) {
        if (job.view === 'encrypt-text') { $('#textInput').value = job.text || ''; show('encrypt-text'); textPw.focus(); return; }
        if (job.view === 'decrypt') { setOpenTab('text'); $('#openText').value = job.text || ''; show('decrypt'); $('#openPassword').focus(); return; }
        if (job.view === 'vault-qr') { qrInput.value = (job.text || '').slice(0, 2000); updateCount(); show('vault-qr'); qrPw.focus(); return; }
        if (job.view === 'encrypt-url') { show('encrypt-file'); await loadFromUrl(job.url || ''); return; }
      }
      show('home');
      return;
    }
    if (view === 'decrypt-file') { show('decrypt'); setOpenTab('file'); return; }
    if (view && $(`.view[data-view="${CSS.escape(view)}"]`)) { show(view); return; }
    show('home');
  }

  start();
})();
