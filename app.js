/* Desktop Snow — UI: i18n (RU/UA/EN), глубина следа, скролл, тосты.
   Без зависимостей. Снежное поле живёт отдельно в snow-hero.js. */
(function () {
  'use strict';

  var I18N = {
    ru: {
      'nav.about': 'О программе',
      'nav.download': 'Скачать',
      'hero.h1': 'Живой снег на\u00a0вашем рабочем столе',
      'hero.spec': 'Windows 10/11 • Portable ZIP • Нативный C++',
      'hero.cta': 'Скачать',
      'hero.depth': 'Ветер и глубина:',
      'hero.mac': 'Версия для macOS',
      'hero.scroll': 'Листайте вниз: обзор и загрузка',
      'depth.light': 'Лёгкий',
      'depth.medium': 'Средняя',
      'depth.deep': 'Глубокий сугроб',
      'details.eyebrow': 'Этап 2',
      'details.title': 'Обзор и загрузка',
      'details.note': 'Здесь появятся возможности, реальные скриншоты интерфейса и кнопки скачивания для Windows 10/11.',
      'toast.mac': 'macOS-версия в разработке — следим за веткой релизов.'
    },
    ua: {
      'nav.about': 'Про програму',
      'nav.download': 'Завантажити',
      'hero.h1': 'Живий сніг на\u00a0вашому робочому столі',
      'hero.spec': 'Windows 10/11 • Portable ZIP • Нативний C++',
      'hero.cta': 'Завантажити',
      'hero.depth': 'Вітер і глибина:',
      'hero.mac': 'Версія для macOS',
      'hero.scroll': 'Гортайте вниз: огляд і завантаження',
      'depth.light': 'Легкий',
      'depth.medium': 'Середня',
      'depth.deep': 'Глибокий замет',
      'details.eyebrow': 'Етап 2',
      'details.title': 'Огляд і завантаження',
      'details.note': 'Тут з’являться можливості, справжні скриншоти інтерфейсу та кнопки завантаження для Windows 10/11.',
      'toast.mac': 'macOS-версія в розробці — стежимо за гілкою релізів.'
    },
    en: {
      'nav.about': 'About',
      'nav.download': 'Download',
      'hero.h1': 'Living snow on\u00a0your desktop',
      'hero.spec': 'Windows 10/11 • Portable ZIP • Native C++',
      'hero.cta': 'Download',
      'hero.depth': 'Wind & depth:',
      'hero.mac': 'macOS version',
      'hero.scroll': 'Scroll for details and download',
      'depth.light': 'Light',
      'depth.medium': 'Medium',
      'depth.deep': 'Deep drift',
      'details.eyebrow': 'Stage 2',
      'details.title': 'Overview and download',
      'details.note': 'Features, real interface screenshots and Windows 10/11 downloads land here next.',
      'toast.mac': 'The macOS build is in progress — watch the releases.'
    }
  };

  var LEVELS = ['light', 'medium', 'deep'];
  var DOC_LANG = { ru: 'ru', ua: 'uk', en: 'en' };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function detectLang() {
    var saved = null;
    try { saved = localStorage.getItem('ds-lang'); } catch (e) {}
    if (saved && I18N[saved]) return saved;
    /* первый экран всегда RU (ТЗ этапа 1); выбор языка запоминается */
    var nav = (navigator.language || 'ru').slice(0, 2).toLowerCase();
    if (nav === 'uk') return 'ua';
    return 'ru';
  }

  var lang = 'ru';
  var level = 'medium';

  function applyLang(next) {
    lang = I18N[next] ? next : 'ru';
    var dict = I18N[lang];

    $$('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });

    $$('.lang-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-setlang') === lang));
    });

    document.documentElement.lang = DOC_LANG[lang] || 'ru';
    try { localStorage.setItem('ds-lang', lang); } catch (e) {}
  }

  function setLevel(next) {
    level = LEVELS.indexOf(next) >= 0 ? next : 'medium';
    var value = $('#depthValue');
    if (value) {
      value.setAttribute('data-i18n', 'depth.' + level);
      value.textContent = I18N[lang]['depth.' + level];
    }
    try {
      window.dispatchEvent(new CustomEvent('snowdepth', { detail: { level: level } }));
    } catch (e) {
      var ev = document.createEvent('CustomEvent');
      ev.initCustomEvent('snowdepth', false, false, { level: level });
      window.dispatchEvent(ev);
    }
  }

  function toast(text) {
    var box = $('#toast');
    var label = $('#toastText');
    if (!box || !label) return;
    label.textContent = text;
    box.hidden = false;
    /* force reflow so the transition runs */
    void box.offsetWidth;
    box.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      box.classList.remove('show');
      setTimeout(function () { box.hidden = true; }, 300);
    }, 3200);
  }

  function init() {
    applyLang(detectLang());
    setLevel('medium');

    $$('.lang-btn').forEach(function (b) {
      b.addEventListener('click', function () { applyLang(b.getAttribute('data-setlang')); });
    });

    var pill = $('#depthPill');
    if (pill) {
      pill.addEventListener('click', function () {
        setLevel(LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]);
      });
    }

    var mac = $('#macPill');
    if (mac) {
      mac.addEventListener('click', function () {
        toast(I18N[lang]['toast.mac']);
        window.open('https://github.com/pusdy40k1337/desktop-snow/releases', '_blank', 'noopener');
      });
    }

    var hint = $('#scrollHint');
    var details = $('#details');
    if (hint && details) {
      hint.addEventListener('click', function () {
        var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        details.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      });
    }

    var nav = $('#nav');
    if (nav) {
      var onScroll = function () {
        nav.classList.toggle('scrolled', window.scrollY > 24);
      };
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
