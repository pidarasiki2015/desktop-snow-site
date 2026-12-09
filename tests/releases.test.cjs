const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const script = ['i18n.js', 'app.js'].map(file => readFileSync(join(__dirname, '..', file), 'utf8')).join('\n');
const api = 'https://api.github.com/repos/pusdy40k1337/desktop-snow/releases';
const releases = 'https://github.com/pusdy40k1337/desktop-snow/releases';
const asset = (name, tag = 'v1.3.3') => ({
  name, size: 2 * 1024 * 1024, browser_download_url: releases + '/download/' + tag + '/' + name
});
const legacy = asset('DesktopSnow.exe');
const installer = asset('DesktopSnow-Setup-1.3.3.exe');
const zip = asset('DesktopSnow-1.3.3-win64.zip');
const release = { tag_name: 'v1.3.3', assets: [legacy, zip, installer] };
const response = (status, data) => ({ status, ok: status === 200, json: async () => data });

async function openPage(fetch, storage = new Map(), prefs = new Map()) {
  const selectors = ['exe', 'zip', 'meta', 'index', 'donate', 'donate-status'];
  const nodes = Object.fromEntries(selectors.map(id => [id, {
    attrs: {}, href: '#', hidden: false, label: {},
    querySelector() { return this.label; },
    removeAttribute(name) { delete this[name]; },
    setAttribute(name, value) { this.attrs[name] = value; }
  }]));
  const langButtons = Object.fromEntries(['en', 'ua', 'ru'].map(lang => [lang, {
    dataset: { setlang: lang }, attrs: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(name, listener) { this[name] = listener; }
  }]));
  const doc = { lang: 'en' };
  const title = { dataset: { i18n: 'hero.title' } };
  const image = { alt: '', getAttribute: () => 'features.alt', setAttribute(name, value) { this[name] = value; } };
  runInNewContext(script, {
    document: {
      readyState: 'complete',
      documentElement: doc,
      querySelector: () => null,
      querySelectorAll(selector) {
        const key = selector.match(/^\[data-(?:release-)?(.+)\]$/)[1];
        if (key === 'setlang') return Object.values(langButtons);
        if (key === 'i18n') return [title];
        if (key === 'i18n-alt') return [image];
        return nodes[key] ? [nodes[key]] : [];
      }
    },
    localStorage: { getItem: key => prefs.get(key) ?? null, setItem: (key, value) => prefs.set(key, value) },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    fetch, AbortController, setTimeout, clearTimeout, URL
  });
  await new Promise(setImmediate);
  return { nodes, storage, prefs, doc, langButtons, title, image };
}

test('latest selects Setup over standalone, displays version/size, and caches for 15 minutes', async () => {
  const requests = [];
  const fetch = async url => { requests.push(url); return response(200, release); };
  const { nodes, storage } = await openPage(fetch);
  assert.equal(nodes.exe.href, installer.browser_download_url);
  assert.equal(nodes.zip.href, zip.browser_download_url);
  assert.equal(nodes.meta.textContent, 'v1.3.3 · 2.0\u00a0MB');
  assert.equal(nodes.index.href, releases);
  assert.equal(nodes.donate.href, undefined);
  assert.equal(nodes.donate.attrs['aria-disabled'], 'true');
  assert.equal((await openPage(fetch, storage)).nodes.exe.href, installer.browser_download_url);
  assert.deepEqual(requests, [api + '/latest']);
  const [key] = storage.keys();
  const old = JSON.parse(storage.get(key));
  old.at -= 15 * 60 * 1000;
  storage.set(key, JSON.stringify(old));
  await openPage(fetch, storage);
  assert.deepEqual(requests, [api + '/latest', api + '/latest']);
});

test('latest 404 falls back to first downloadable release in recent list', async () => {
  const requests = [];
  const { nodes } = await openPage(async url => {
    requests.push(url);
    return url.endsWith('/latest') ? response(404) : response(200, [
      { tag_name: 'v1.3.4', assets: [asset('mystery.exe')] },
      { ...release, prerelease: true }, { tag_name: 'v1.3.2', assets: [legacy] }
    ]);
  });
  assert.deepEqual(requests, [api + '/latest', api + '?per_page=5']);
  assert.equal(nodes.exe.href, installer.browser_download_url);
  assert.equal(nodes.zip.hidden, false);
});

test('network errors and API limits use the Releases link without spurious ZIP link', async () => {
  for (const fetch of [
    async () => { throw new Error('offline'); },
    async url => {
      assert.equal(url, api + '/latest');
      return response(403);
    }
  ]) {
    const { nodes, storage } = await openPage(fetch);
    assert.equal(nodes.exe.href, releases);
    assert.equal(nodes.exe.label.textContent, 'View Windows downloads');
    assert.equal(nodes.zip.hidden, true);
    assert.equal(nodes.zip.href, undefined);
    assert.equal(nodes.meta.hidden, true);
    assert.equal(storage.size, 0);
  }
});


test('switching and reloading language works for pending, delayed, and cached release data', async () => {
  let finish;
  const { nodes, storage, prefs, doc, langButtons, title, image } = await openPage(() =>
    new Promise(resolve => { finish = resolve; }));
  assert.equal(doc.lang, 'en');
  assert.equal(langButtons.en.attrs['aria-pressed'], 'true');
  langButtons.ua.click();
  assert.equal(doc.lang, 'uk');
  assert.equal(langButtons.en.attrs['aria-pressed'], 'false');
  assert.equal(langButtons.ua.attrs['aria-pressed'], 'true');
  assert.equal(prefs.get('ds_lang'), 'ua');
  assert.equal(title.textContent, 'Нехай на робочому столі падає сніг');
  assert.match(image.alt, /Налаштування Desktop Snow/);
  assert.equal(nodes.exe.label.textContent, 'Переглянути завантаження для Windows');
  finish(response(200, release));
  await new Promise(setImmediate);
  assert.equal(nodes.exe.label.textContent, 'Завантажити для Windows');
  assert.equal(nodes.meta.textContent, 'v1.3.3 · 2,0\u00a0МБ');
  langButtons.ru.click();
  assert.equal(doc.lang, 'ru');
  assert.equal(nodes.exe.label.textContent, 'Скачать для Windows');
  const reload = await openPage(() => assert.fail('cache should prevent a fetch'), storage, prefs);
  assert.equal(reload.doc.lang, 'ru');
  assert.equal(reload.langButtons.ru.attrs['aria-pressed'], 'true');
  assert.equal(reload.nodes.exe.label.textContent, 'Скачать для Windows');
  const fallback = await openPage(async () => response(429), new Map(), prefs);
  assert.equal(fallback.nodes.exe.label.textContent, 'К загрузкам для Windows');
});
