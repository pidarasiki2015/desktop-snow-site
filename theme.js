/* Independent appearance control. Runs in the head before the first paint. */
(() => {
  'use strict';
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const key = 'desktop_snow_theme';
  const modes = ['system', 'light', 'dark'];
  const labels = {
    en: ['Theme', 'Use system theme', 'Light theme', 'Dark theme'],
    ru: ['Тема', 'Как в системе', 'Светлая тема', 'Тёмная тема'],
    uk: ['Тема', 'Як у системі', 'Світла тема', 'Темна тема']
  };
  const read = value => modes.includes(value) ? value : 'system';
  let choice = 'system', buttons = [];
  try { choice = read(localStorage.getItem(key)); } catch (_) {}
  function apply() {
    const dark = choice === 'dark' || (choice === 'system' && system.matches);
    const tone = dark ? 'dark' : 'light';
    root.dataset.theme = tone;
    root.style.colorScheme = tone;
    // Keep the blank canvas and browser chrome consistent before styles load.
    root.style.backgroundColor = dark ? '#141e2a' : '#f8f9f7';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = dark ? '#101c2a' : '#1d3148';
    buttons.forEach(button => {
      const chosen = button.dataset.themeMode === choice;
      button.setAttribute('aria-checked', String(chosen));
      button.tabIndex = chosen ? 0 : -1;
    });
  }
  function choose(mode) {
    choice = read(mode);
    try { localStorage.setItem(key, choice); } catch (_) {}
    apply();
  }
  apply();
  const systemChanged = () => { if (choice === 'system') apply(); };
  if (system.addEventListener) system.addEventListener('change', systemChanged);
  else system.addListener(systemChanged);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = event.key === null ? 'system' : read(event.newValue);
      apply();
    }
  });
  function bind() {
    const control = document.getElementById('site-appearance');
    if (!control) return;
    buttons = [...control.querySelectorAll('[data-theme-mode]')];
    const title = document.getElementById('site-appearance-label');
    function localize() {
      const lang = root.lang.toLowerCase().split('-')[0];
      const [heading, ...names] = labels[lang] || labels[lang === 'ua' ? 'uk' : 'en'];
      control.setAttribute('aria-label', heading);
      title.textContent = heading;
      buttons.forEach((button, i) => {
        button.setAttribute('aria-label', names[i]);
        button.title = names[i];
      });
    }
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => choose(button.dataset.themeMode));
      button.addEventListener('keydown', event => {
        const direction = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 :
          ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 0;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
          direction ? (i + direction + buttons.length) % buttons.length : -1;
        if (next < 0) return;
        event.preventDefault();
        choose(buttons[next].dataset.themeMode);
        buttons[next].focus();
      });
    });
    new MutationObserver(localize).observe(root, {attributes: true, attributeFilter: ['lang']});
    localize();
    apply();
    control.hidden = false;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, {once: true});
  else bind();
})();
