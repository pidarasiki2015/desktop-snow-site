/* Desktop Snow site copy. Keys belong to data-i18n and data-i18n-{attribute}. */
const DesktopSnowI18n = (() => {
  'use strict';

  const languages = ['en', 'ua', 'ru'];
  const locales = { en: 'en', ua: 'uk', ru: 'ru' };
  const copy = {
    'page.title': ['Desktop Snow | Interactive snowfall for Windows', 'Desktop Snow | Інтерактивний сніг для Windows', 'Desktop Snow | Интерактивный снег для Windows'],
    'page.description': ['Watch snow settle on your windows and taskbar. Make snowballs, build snowmen and decorate your Windows desktop.', 'Дивіться, як сніг осідає на вікнах і панелі завдань. Ліпіть сніжки, будуйте сніговиків і прикрашайте робочий стіл Windows.', 'Смотрите, как снег оседает на окнах и панели задач. Лепите снежки, стройте снеговиков и украшайте рабочий стол Windows.'],
    'page.socialDescription': ['Snow that settles on your windows and taskbar, with snowballs, snowmen and a tiny snowplow.', 'Сніг на вікнах і панелі завдань, сніжки, сніговики та маленький снігоприбирач.', 'Снег на окнах и панели задач, снежки, снеговики и крошечный снегоуборщик.'],
    'nav.skip': ['Skip to features', 'Перейти до можливостей', 'Перейти к возможностям'],
    'nav.home': ['Desktop Snow home', 'Головна сторінка Desktop Snow', 'Главная страница Desktop Snow'],
    'nav.main': ['Main navigation', 'Основна навігація', 'Основная навигация'],
    'nav.features': ['Features', 'Можливості', 'Возможности'],
    'nav.demo': ['Demo', 'Демо', 'Демо'],
    'nav.faq': ['FAQ', 'Запитання', 'Вопросы'],
    'nav.download': ['Download', 'Завантажити', 'Скачать'],
    'nav.language': ['Language', 'Мова', 'Язык'],
    'hero.platform': ['For Windows 10 and 11', 'Для Windows 10 і 11', 'Для Windows 10 и 11'],
    'hero.title': ['Let it snow on your desktop', 'Нехай на робочому столі падає сніг', 'Пусть на рабочем столе идёт снег'],
    'hero.lead': ['Snow piles up on your windows and taskbar. Shake a window to send it sliding, or roll what falls into a snowball.', 'Сніг накопичується на вікнах і панелі завдань. Струсіть вікно, щоб сніг злетів униз, або зліпіть із нього сніжку.', 'Снег скапливается на окнах и панели задач. Встряхните окно, чтобы снег соскользнул вниз, или слепите из него снежок.'],
    'hero.explore': ['See what it does', 'Що вміє застосунок', 'Что умеет приложение'],
    'scene.controls': ['Snow scene controls', 'Керування сніговою сценою', 'Управление снежной сценой'],
    'scene.reset': ['Reset snow', 'Скинути сніг', 'Сбросить снег'],
    'scene.blizzard': ['Blizzard', 'Хуртовина', 'Метель'],
    'features.eyebrow': ['On your desktop', 'На робочому столі', 'На рабочем столе'],
    'features.title': ['Windowsills made of snow', 'Підвіконня зі снігу', 'Подоконники из снега'],
    'features.lead': ['It starts as snowfall. Give it a minute and the edges of your desktop become something you can play with.', 'Усе починається зі снігопаду. За хвилину зі снігом на краях вікон уже можна гратися.', 'Всё начинается со снегопада. Через минуту со снегом на краях окон уже можно играть.'],
    'features.drifts.title': ['Snow that sticks', 'Сніг, що не зникає', 'Снег, который не исчезает'],
    'features.drifts.body': ['Drifts build along window tops and the taskbar. Shake a window to send its snow down to the next surface.', 'На верхніх краях вікон і панелі завдань ростуть замети. Струсіть вікно, і сніг упаде на те, що під ним.', 'На верхних краях окон и панели задач растут сугробы. Встряхните окно, и снег упадёт на то, что под ним.'],
    'features.snowmen.title': ['Snowballs and snowmen', 'Сніжки та сніговики', 'Снежки и снеговики'],
    'features.snowmen.body': ['Roll and throw snowballs to dent drifts. Stack three to build a snowman. You can pick him up and throw him, too.', 'Ліпіть і кидайте сніжки, щоб залишати вм’ятини в заметах. Поставте три сніжки одна на одну, щоб зібрати сніговика. Його теж можна підняти й кинути.', 'Лепите и бросайте снежки, чтобы оставлять вмятины в сугробах. Поставьте три снежка друг на друга, чтобы собрать снеговика. Его тоже можно поднять и бросить.'],
    'features.plow.title': ['A tiny taskbar snowplow', 'Маленький снігоприбирач на панелі завдань', 'Маленький снегоуборщик на панели задач'],
    'features.plow.body': ['Call it from the tray or let it come out on its own. It clears the drift and topples taskbar snowmen, which rebuild in place.', 'Викличте його з меню в області сповіщень або дочекайтеся, поки він виїде сам. Він розчищає замети й збиває сніговиків, які потім відновлюються на тому ж місці.', 'Вызовите его из меню в области уведомлений или дождитесь, пока он выедет сам. Он расчищает сугробы и сбивает снеговиков, которые потом восстанавливаются на месте.'],
    'features.decor.title': ['Decorate to fit your desktop', 'Прикрасьте робочий стіл на свій смак', 'Украсьте рабочий стол на свой вкус'],
    'features.decor.body': ['Place trees, garlands, gifts and more. Change their color and scale without starting over.', 'Розставляйте ялинки, гірлянди, подарунки та інші прикраси. Змінюйте їхній колір і розмір, не розставляючи заново.', 'Расставляйте ёлки, гирлянды, подарки и другие украшения. Меняйте их цвет и размер, не расставляя заново.'],
    'features.settings': ['Desktop Snow settings', 'Налаштування Desktop Snow', 'Настройки Desktop Snow'],
    'features.alt': ['Desktop Snow settings with decoration and color controls', 'Налаштування Desktop Snow з параметрами прикрас і вибором кольору', 'Настройки Desktop Snow с параметрами украшений и выбором цвета'],
    'features.caption': ['Adjust snowfall, decorations and behavior from the settings window', 'Налаштовуйте снігопад, прикраси та поведінку застосунку у вікні налаштувань', 'Настраивайте снегопад, украшения и поведение приложения в окне настроек'],
    'demo.eyebrow': ['A closer look', 'Погляд зблизька', 'Поближе'],
    'demo.title': ['Set the pace of winter', 'Налаштуйте свою зиму', 'Настройте свою зиму'],
    'demo.lead': ['Go from a light dusting to a proper snowfall. Adjust how much snow settles and how it reacts to your cursor.', 'Від кількох сніжинок до справжнього снігопаду. Виберіть, скільки снігу осідатиме й як він реагуватиме на курсор.', 'От нескольких снежинок до настоящего снегопада. Выберите, сколько снега будет оседать и как он будет реагировать на курсор.'],
    'demo.alt': ['Desktop Snow settings showing controls for snowfall and snowdrifts', 'Вікно налаштувань Desktop Snow з параметрами снігопаду й заметів', 'Окно настроек Desktop Snow с параметрами снегопада и сугробов'],
    'demo.caption': ['Snowfall settings · Demo video to come', 'Налаштування снігопаду · Відео з’явиться згодом', 'Настройки снегопада · Видео появится позже'],
    'faq.eyebrow': ['Before you install', 'Перед встановленням', 'Перед установкой'],
    'faq.title': ['Trust & FAQ', 'Безпека й поширені запитання', 'Безопасность и частые вопросы'],
    'faq.lead': ['The app is built in native C++20 with Direct2D, and it doesn’t send telemetry. Source code and release files are public on GitHub.', 'Застосунок написаний на C++20 із Direct2D і не надсилає телеметрію. Вихідний код і файли релізів відкриті на GitHub.', 'Приложение написано на C++20 с Direct2D и не отправляет телеметрию. Исходный код и файлы релизов открыты на GitHub.'],
    'faq.source': ['Browse the source', 'Переглянути вихідний код', 'Посмотреть исходный код'],
    'faq.fullscreen.question': ['Will it get in the way of a game or video?', 'Чи заважатиме він іграм або відео?', 'Будет ли он мешать играм или видео?'],
    'faq.fullscreen.answer': ['Desktop Snow automatically hides and pauses when a fullscreen app takes over, then resumes on its own. The app aims for near-zero CPU use while paused, not while actively drawing snow.', 'Desktop Snow автоматично ховається та стає на паузу, коли інший застосунок переходить у повноекранний режим. Потім снігопад відновлюється сам. Застосунок майже не навантажує процесор саме на паузі, а не під час снігопаду.', 'Desktop Snow автоматически скрывается и встаёт на паузу, когда другое приложение переходит в полноэкранный режим. Затем снегопад возобновляется сам. Приложение почти не нагружает процессор именно на паузе, а не во время снегопада.'],
    'faq.hash.question': ['How do downloads and updates get checked?', 'Як перевіряються завантаження й оновлення?', 'Как проверяются загрузки и обновления?'],
    'faq.hash.answer': ['Desktop Snow verifies update downloads with SHA-256 before applying them. You can also compare the SHA-256 of a manually downloaded file to the value on its GitHub release page.', 'Desktop Snow перевіряє SHA-256 завантаженого оновлення, перш ніж його застосувати. Якщо ви завантажуєте файл вручну, порівняйте його SHA-256 зі значенням на сторінці релізу GitHub.', 'Desktop Snow проверяет SHA-256 загруженного обновления перед применением. Если вы скачиваете файл вручную, сравните его SHA-256 со значением на странице релиза GitHub.'],
    'faq.smartscreen.question': ['What if Windows SmartScreen shows a warning?', 'Що робити, якщо Windows SmartScreen показує попередження?', 'Что делать, если Windows SmartScreen показывает предупреждение?'],
    'faq.smartscreen.intro': ['New indie executables may not have a reputation with SmartScreen yet. First verify the download came from the official GitHub release and its SHA-256 matches. If you trust the file and choose to proceed, select', 'SmartScreen може ще не знати нові програми від незалежних розробників. Спочатку переконайтеся, що файл узято з офіційного релізу GitHub і його SHA-256 збігається. Якщо ви довіряєте файлу й вирішили продовжити, натисніть', 'SmartScreen может ещё не знать новые программы независимых разработчиков. Сначала убедитесь, что файл взят из официального релиза GitHub и его SHA-256 совпадает. Если вы доверяете файлу и решили продолжить, нажмите'],
    'faq.smartscreen.more': ['More info', 'Докладніше (More info)', 'Подробнее (More info)'],
    'faq.smartscreen.then': [', then', ', а потім', ', а затем'],
    'faq.smartscreen.run': ['Run anyway', 'Усе одно запустити (Run anyway)', 'Выполнить в любом случае (Run anyway)'],
    'faq.smartscreen.end': ['if Windows offers it.', 'якщо Windows запропонує цю кнопку.', 'если Windows предложит эту кнопку.'],
    'faq.install.question': ['Do I have to install it?', 'Чи обов’язково встановлювати застосунок?', 'Обязательно ли устанавливать приложение?'],
    'faq.install.answer': ['No. Use Setup for a per-user installation, or unzip the portable release into its own folder and use START.cmd.', 'Ні. Запустіть Setup, щоб встановити застосунок для свого облікового запису, або розпакуйте портативну версію в окрему папку й запустіть START.cmd.', 'Нет. Запустите Setup, чтобы установить приложение для своей учётной записи, или распакуйте портативную версию в отдельную папку и запустите START.cmd.'],
    'downloads.platform': ['Windows 10 (2004+) and 11 · x64', 'Windows 10 (2004+) і 11 · x64', 'Windows 10 (2004+) и 11 · x64'],
    'downloads.title': ['Download Desktop Snow', 'Завантажити Desktop Snow', 'Скачать Desktop Snow'],
    'downloads.direct': ['Download for Windows', 'Завантажити для Windows', 'Скачать для Windows'],
    'downloads.fallback': ['View Windows downloads', 'Переглянути завантаження для Windows', 'К загрузкам для Windows'],
    'downloads.portable': ['Portable ZIP', 'Портативний ZIP', 'Портативный ZIP'],
    'downloads.index': ['GitHub Releases', 'Релізи на GitHub', 'Релизы на GitHub'],
    'downloads.zip': ['ZIP', 'ZIP', 'ZIP'],
    'units.b': ['B', 'Б', 'Б'],
    'units.kb': ['KB', 'КБ', 'КБ'],
    'units.mb': ['MB', 'МБ', 'МБ'],
    'footer.links': ['Project links', 'Посилання проєкту', 'Ссылки проекта'],
    'footer.support': ['Support on Ko-fi', 'Підтримати на Ko-fi', 'Поддержать на Ko-fi'],
    'footer.supportStatus': ['Not set up yet', 'Ще не налаштовано', 'Пока не настроено']
  };

  let language = 'en';
  const t = key => copy[key]?.[languages.indexOf(language)] ?? key;
  const locale = () => locales[language];

  function apply() {
    document.documentElement.lang = locale();
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    for (const attr of ['alt', 'aria-label', 'title', 'content']) {
      const marker = 'data-i18n-' + attr;
      document.querySelectorAll('[' + marker + ']').forEach(el => el.setAttribute(attr, t(el.getAttribute(marker))));
    }
    document.querySelectorAll('[data-setlang]').forEach(
      button => button.setAttribute('aria-pressed', String(button.dataset.setlang === language))
    );
  }

  function init(onChange) {
    try {
      const saved = localStorage.getItem('ds_lang');
      if (languages.includes(saved)) language = saved;
    } catch (_) {}
    apply();
    document.querySelectorAll('[data-setlang]').forEach(button => button.addEventListener('click', () => {
      const next = button.dataset.setlang;
      if (!languages.includes(next) || language === next) return;
      language = next;
      try { localStorage.setItem('ds_lang', language); } catch (_) {}
      apply();
      onChange();
    }));
  }

  return { t, locale, init, english: Object.fromEntries(Object.entries(copy).map(([key, row]) => [key, row[0]])) };
})();
