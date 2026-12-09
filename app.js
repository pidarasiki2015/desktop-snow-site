/* Desktop Snow: release links and support. No client dependencies. */
const DONATE_URL = 'https://ko-fi.com/yourname';

(function () {
  'use strict';

  const REPO = 'pusdy40k1337/desktop-snow';
  const RELEASES = 'https://github.com/' + REPO + '/releases';
  const API = 'https://api.github.com/repos/' + REPO + '/releases';
  const CACHE_KEY = 'desktop-snow-release-v1';
  const CACHE_TTL = 15 * 60 * 1000;

  function each(selector, action) {
    document.querySelectorAll(selector).forEach(action);
  }

  function validAsset(asset) {
    return asset && typeof asset.name === 'string' && Number.isFinite(asset.size) && asset.size > 0 &&
      typeof asset.browser_download_url === 'string' && asset.browser_download_url.startsWith(RELEASES + '/download/');
  }

  function selectRelease(release) {
    if (!release || release.draft || typeof release.tag_name !== 'string' || !release.tag_name.trim() ||
        !Array.isArray(release.assets)) return null;
    const assets = release.assets.filter(validAsset);
    const exe = assets.find(asset => /^DesktopSnow-Setup(?:-.*)?\.exe$/i.test(asset.name)) ||
      assets.find(asset => /^DesktopSnow(?:-.*)?\.exe$/i.test(asset.name));
    const zip = assets.find(asset => /^DesktopSnow(?:-.*)?-(?:win64|portable)\.zip$/i.test(asset.name));
    if (!exe && !zip) return null;
    return { tag: release.tag_name, exe, zip };
  }

  function readCache() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      if (cached && Number.isFinite(cached.at) && cached.at <= Date.now() && Date.now() - cached.at < CACHE_TTL &&
          typeof cached.tag === 'string' && (validAsset(cached.exe) || validAsset(cached.zip))) {
        return { tag: cached.tag, exe: validAsset(cached.exe) ? cached.exe : null,
          zip: validAsset(cached.zip) ? cached.zip : null };
      }
    } catch (_) {
      // A private browsing profile may disallow storage; use the API instead.
    }
    return null;
  }

  async function fetchRelease() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const get = suffix => fetch(API + suffix, { signal: controller.signal });
    try {
      const latest = await get('/latest');
      if (latest.ok) {
        const release = selectRelease(await latest.json());
        if (release) return release;
      } else if (latest.status !== 404) {
        // Do not send a second request against a rate-limited API.
        return null;
      }

      // When there is no stable release (or it lacks binaries), look for the
      // first release with downloads in GitHub's newest-first release list.
      const recent = await get('?per_page=5');
      if (!recent.ok) return null;
      const releases = await recent.json();
      if (!Array.isArray(releases)) return null;
      for (const release of releases) {
        const selected = selectRelease(release);
        if (selected) return selected;
      }
    } catch (_) {
      // Offline, blocked, invalid response, or timeout: use the Releases link.
    } finally {
      clearTimeout(timeout);
    }
    return null;
  }

  const { t, locale } = DesktopSnowI18n;
  let currentRelease = null;

  function formatSize(bytes) {
    const number = (value, digits = 0) => new Intl.NumberFormat(locale(), {
      minimumFractionDigits: digits, maximumFractionDigits: digits
    }).format(value);
    const unit = (value, digits, key) => number(value, digits) + '\u00a0' + t(key);
    if (bytes < 1024) return unit(bytes, 0, 'units.b');
    if (bytes < 1024 * 1024) return unit(Math.round(bytes / 1024), 0, 'units.kb');
    return unit(bytes / (1024 * 1024), 1, 'units.mb');
  }

  function renderRelease() {
    const release = currentRelease;
    const exe = release && release.exe;
    const zip = release && release.zip;
    each('[data-release-exe]', link => {
      link.href = exe ? exe.browser_download_url : RELEASES;
      const label = link.querySelector('[data-release-exe-label]');
      if (label) label.textContent = t(exe ? 'downloads.direct' : 'downloads.fallback');
    });
    each('[data-release-zip]', link => {
      link.hidden = !zip;
      if (zip) link.href = zip.browser_download_url;
      else link.removeAttribute('href');
    });
    each('[data-release-meta]', el => {
      el.textContent = release ? release.tag + ' · ' + (exe ? formatSize(exe.size) : t('downloads.zip') + ' ' + formatSize(zip.size)) : '';
      el.hidden = !release;
    });
    each('[data-release-index]', link => { link.href = RELEASES; });
  }

  async function initRelease() {
    const cached = readCache();
    if (cached) {
      currentRelease = cached;
      renderRelease();
      return;
    }
    const release = await fetchRelease();
    if (release) {
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), ...release })); } catch (_) {}
    }
    currentRelease = release;
    renderRelease();
  }

  function init() {
    DesktopSnowI18n.init(renderRelease);
    renderRelease();
    const donateUrl = new URL(DONATE_URL);
    const donateReady = donateUrl.origin === 'https://ko-fi.com' &&
      donateUrl.pathname.length > 1 && donateUrl.pathname.replace(/\/$/, '') !== '/yourname';
    each('[data-donate]', link => {
      if (donateReady) {
        link.href = DONATE_URL;
        link.removeAttribute('aria-disabled');
        link.removeAttribute('tabindex');
      } else {
        link.removeAttribute('href');
        link.setAttribute('role', 'link');
        link.setAttribute('aria-disabled', 'true');
        link.setAttribute('tabindex', '-1');
      }
    });
    each('[data-donate-status]', el => { el.hidden = donateReady; });

    initRelease();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
