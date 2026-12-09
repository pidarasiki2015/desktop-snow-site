const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const script = readFileSync(join(__dirname, '..', 'app.js'), 'utf8');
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

async function openPage(fetch, storage = new Map()) {
  const selectors = ['exe', 'zip', 'meta', 'index', 'donate', 'donate-status'];
  const nodes = Object.fromEntries(selectors.map(id => [id, {
    attrs: {}, href: '#', hidden: false, label: {},
    querySelector() { return this.label; },
    removeAttribute(name) { delete this[name]; },
    setAttribute(name, value) { this.attrs[name] = value; }
  }]));
  runInNewContext(script, {
    document: {
      readyState: 'complete',
      querySelector: () => null,
      querySelectorAll(selector) {
        const key = selector.match(/^\[data-(?:release-)?(.+)\]$/)[1];
        return [nodes[key]];
      }
    },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    fetch, AbortController, setTimeout, clearTimeout, URL
  });
  await new Promise(setImmediate);
  return { nodes, storage };
}

test('latest selects Setup over standalone, displays version/size, and caches for 15 minutes', async () => {
  const requests = [];
  const fetch = async url => { requests.push(url); return response(200, release); };
  const { nodes, storage } = await openPage(fetch);
  assert.equal(nodes.exe.href, installer.browser_download_url);
  assert.equal(nodes.zip.href, zip.browser_download_url);
  assert.equal(nodes.meta.textContent, 'v1.3.3 · 2.0 MB');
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
