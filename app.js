/* Desktop Snow — UI: i18n (RU/UA/EN), тост macOS, состояние шапки, скролл.
   Без зависимостей. Снежное поле живёт отдельно в snow-hero.js. */
(function () {
  'use strict';

  var I18N = {
    ru: {
      'nav.features': 'Возможности',
      'nav.download': 'Скачать',
      'hero.badge': 'Portable • Без установки',
      'hero.h1': 'Живой снег на\u00a0рабочем столе',
      'hero.lead': 'Нативный C++ оверлей с\u00a0физикой сугробов, реакцией на\u00a0курсор и\u00a0мгновенной паузой в\u00a0полноэкранных играх.',
      'hero.cta': 'Скачать для Windows',
      'hero.mac': 'Версия для macOS',
      'hero.clear': 'Сбросить следы',
      'hero.blizzard': 'Метель',
      'details.eyebrow': 'Этап 2',
      'details.title': 'Возможности и загрузка',
      'details.note': 'Здесь появятся возможности, реальные скриншоты интерфейса и кнопки скачивания для Windows 10/11.',
      'toast.mac': 'macOS-версия в разработке — следим за веткой релизов.'
    },
    ua: {
      'nav.features': 'Можливості',
      'nav.download': 'Завантажити',
      'hero.badge': 'Portable • Без встановлення',
      'hero.h1': 'Живий сніг на\u00a0робочому столі',
      'hero.lead': 'Нативний C++ оверлей із\u00a0фізикою заметів, реакцією на\u00a0курсор і\u00a0миттєвою паузою в\u00a0повноекранних іграх.',
      'hero.cta': 'Завантажити для Windows',
      'hero.mac': 'Версія для macOS',
      'hero.clear': 'Скинути сліди',
      'hero.blizzard': 'Хуртовина',
      'details.eyebrow': 'Етап 2',
      'details.title': 'Можливості та завантаження',
      'details.note': 'Тут з’являться можливості, справжні скриншоти інтерфейсу та кнопки завантаження для Windows 10/11.',
      'toast.mac': 'macOS-версія в розробці — стежимо за гілкою релізів.'
    },
    en: {
      'nav.features': 'Features',
      'nav.download': 'Download',
      'hero.badge': 'Portable • No install',
      'hero.h1': 'Living snow on\u00a0your desktop',
      'hero.lead': 'A native C++ overlay with snowdrift physics, cursor trails and instant pause in fullscreen games.',
      'hero.cta': 'Download for Windows',
      'hero.mac': 'macOS version',
      'hero.clear': 'Clear trails',
      'hero.blizzard': 'Blizzard',
      'details.eyebrow': 'Stage 2',
      'details.title': 'Features and download',
      'details.note': 'Features, real interface screenshots and Windows 10/11 downloads land here next.',
      'toast.mac': 'The macOS build is in progress — watch the releases.'
    }
  };

  var DOC_LANG = { ru: 'ru', ua: 'uk', en: 'en' };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function detectLang() {
    var saved = null;
    try { saved = localStorage.getItem('ds-lang'); } catch (e) {}
    if (saved && I18N[saved]) return saved;
    /* первый визит — RU (ТЗ этапа 1); украинская локаль получает UA */
    var nav = (navigator.language || 'ru').slice(0, 2).toLowerCase();
    return nav === 'uk' ? 'ua' : 'ru';
  }

  var lang = 'ru';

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

  function toast(text) {
    var box = $('#toast');
    var label = $('#toastText');
    if (!box || !label) return;
    label.textContent = text;
    box.hidden = false;
    void box.offsetWidth;
    box.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      box.classList.remove('show');
      setTimeout(function () { box.hidden = true; }, 260);
    }, 3200);
  }

  function init() {
    applyLang(detectLang());

    $$('.lang-btn').forEach(function (b) {
      b.addEventListener('click', function () { applyLang(b.getAttribute('data-setlang')); });
    });

    var mac = $('#macBtn');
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
      var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 24); };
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
