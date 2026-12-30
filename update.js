// Installed code and links stay local. GitHub supplies version numbers and plain text only.
(() => {
  'use strict';
  const endpoint = 'https://raw.githubusercontent.com/Jinger-Gong/wechat-markdown-archiver/main/updates.json';
  const current = archiveAPI.version;
  if (!current) {
    document.getElementById('checkUpdate').disabled = true;
    document.getElementById('autoUpdate').disabled = true;
    return;
  }
  const autoKey = 'updates.auto';
  const cacheKey = 'updates.cache';
  const byId = id => document.getElementById(id);
  const auto = byId('autoUpdate');
  const button = byId('checkUpdate');
  const status = byId('updateStatus');
  const panel = byId('newVersion');
  byId('currentVersion').textContent = 'v' + current;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  function valid(info) {
    return typeof info?.version === 'string' && /^\d{1,5}(?:\.\d{1,5}){2}$/.test(info.version)
      && Array.isArray(info.notes) && info.notes.length <= 6
      && info.notes.every(line => typeof line === 'string' && line.length <= 160);
  }
  function newer(version) {
    const local = current.split('.').map(Number);
    for (const [i, part] of version.split('.').entries()) {
      if (Number(part) !== local[i]) return Number(part) > local[i];
    }
    return false;
  }
  function render(info) {
    panel.hidden = !info || !newer(info.version);
    if (panel.hidden) return;
    byId('versionTitle').textContent = '发现新版本 v' + info.version;
    byId('versionNotes').replaceChildren(...info.notes.map(line => {
      const li = document.createElement('li');
      li.textContent = line;
      return li;
    }));
  }
  function showFailure() {
    status.textContent = panel.hidden ? '检查失败，可稍后重试。文章归档不受影响。'
      : '检查失败，以下是上次检查到的版本。';
  }

  const cached = read(cacheKey);
  let last = valid(cached?.info) ? cached.info : null;
  async function check() {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = '检查中…';
    status.textContent = '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(endpoint, {
        signal: controller.signal, cache: 'no-store', credentials: 'omit',
        referrerPolicy: 'no-referrer', redirect: 'error'
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const info = await response.json();
      if (!valid(info)) throw new Error('Invalid version data');
      last = info;
      save(cacheKey, { current, time: Date.now(), info });
      render(info);
      if (panel.hidden) status.textContent = '已是最新版本 · v' + current;
    } catch {
      save(cacheKey, { current, time: Date.now(), info: last, failed: true });
      showFailure();
    } finally {
      clearTimeout(timeout);
      button.disabled = false;
      button.textContent = '检查更新';
    }
  }

  auto.checked = read(autoKey) !== false;
  auto.addEventListener('change', () => {
    if (!save(autoKey, auto.checked)) {
      auto.checked = !auto.checked;
      status.textContent = '设置未能保存，请检查浏览器存储。';
      return;
    }
    if (auto.checked) check();
    else status.textContent = '已关闭自动检查，仍可手动检查更新。';
  });
  button.addEventListener('click', check);
  render(last);
  // Successful responses last one day; avoid repeated failed requests while offline.
  if (auto.checked) {
    const age = Date.now() - cached?.time;
    const ttl = cached?.failed ? 30 * 60 * 1000 : 24 * 60 * 60 * 1000;
    if (cached?.current !== current || !(age >= 0 && age < ttl) || (!last && !cached?.failed)) check();
    else if (cached.failed) showFailure();
  }
})();
