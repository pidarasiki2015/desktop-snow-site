/* Desktop Snow site copy. Keys belong to data-i18n and data-i18n-{attribute}. */
const DesktopSnowI18n = (() => {
  'use strict';

  const languages = ['en', 'ua', 'ru'];
  const locales = { en: 'en', ua: 'uk', ru: 'ru' };
  const copy = {
    'page.title': ["Desktop Snow | Snow on your Windows desktop", "Desktop Snow | Сніг на робочому столі Windows", "Desktop Snow | Снег на рабочем столе Windows"],
    'page.description': ["Desktop Snow adds snowfall to Windows 10 and 11. Snow settles on your windows and taskbar, where you can roll it into snowballs.", "Desktop Snow додає снігопад у Windows 10 та 11. Сніг осідає на вікнах і панелі завдань, де з нього можна ліпити сніжки.", "Desktop Snow добавляет снегопад в Windows 10 и 11. Снег оседает на окнах и панели задач, где из него можно лепить снежки."],
    'page.socialDescription': ["Shake snow off a window, build a snowman, or call a tiny plow to clear your taskbar.", "Струсіть сніг із вікна, зберіть сніговика або викличте маленький снігоприбирач на панель завдань.", "Стряхните снег с окна, соберите снеговика или вызовите маленький снегоуборщик на панель задач."],
    'nav.skip': ["Skip to features", "Перейти до можливостей", "Перейти к возможностям"],
    'nav.home': ['Desktop Snow home', 'Головна сторінка Desktop Snow', 'Главная страница Desktop Snow'],
    'nav.main': ['Main navigation', 'Основна навігація', 'Основная навигация'],
    'nav.features': ['Features', 'Можливості', 'Возможности'],
    'nav.demo': ['Demo', 'Демо', 'Демо'],
    'nav.faq': ['FAQ', 'Запитання', 'Вопросы'],
    'nav.download': ['Download', 'Завантажити', 'Скачать'],
    'nav.language': ['Language', 'Мова', 'Язык'],
    'hero.platform': ["For Windows 10 and 11", "Для Windows 10 та 11", "Для Windows 10 и 11"],
    'hero.title': ["Let it snow on your desktop", "Живий сніг на робочому столі", "Живой снег на рабочем столе"],
    'hero.lead': ["Snow piles up on open windows and your taskbar. Shake a window to clear it off, roll snowballs, or build a snowman. Fullscreen games pause it automatically.", "Кучугури ростуть прямо на вікнах і панелі завдань. Струсіть вікно, щоб скинути сніг, зліпіть сніжку або зберіть сніговика. У повноекранних іграх програма сама стає на паузу.", "Сугробы растут прямо на окнах и панели задач. Встряхните окно, чтобы стряхнуть снег, слепите снежок или соберите снеговика. В полноэкранных играх программа сама ставится на паузу."],
    'hero.explore': ["See features", "Можливості", "Возможности"],
    'scene.controls': ['Snow scene controls', 'Керування сніговою сценою', 'Управление снежной сценой'],
    'scene.reset': ['Reset snow', 'Скинути сніг', 'Сбросить снег'],
    'scene.blizzard': ['Blizzard', 'Хуртовина', 'Метель'],
    'features.eyebrow': ["Features", "Можливості", "Возможности"],
    'features.title': ["What you can do with the snow", "Що можна робити зі снігом", "Что можно делать со снегом"],
    'features.lead': ["Leave the snow falling while you work, or move a window to see it tumble.", "Хай сніг падає, поки ви працюєте. Або посуньте вікно й подивіться, як він посиплеться вниз.", "Пусть снег идёт, пока вы работаете. Или сдвиньте окно и посмотрите, как он посыплется вниз."],
    'features.drifts.title': ["Drifts on windows and the taskbar", "Кучугури на вікнах і панелі завдань", "Сугробы на окнах и панели задач"],
    'features.drifts.body': ["Snow collects on the taskbar and the tops of open windows. Move or shake a window to send its drift tumbling.", "Сніг збирається на панелі завдань і верхніх краях вікон. Посуньте чи струсіть вікно, і кучугура посиплеться вниз.", "Снег собирается на панели задач и верхних краях окон. Сдвиньте или встряхните окно, и сугроб посыплется вниз."],
    'features.snowmen.title': ["Roll a snowball", "Зліпіть сніжку", "Слепите снежок"],
    'features.snowmen.body': ["Hold the mouse button on a drift to roll a snowball. Throw it at a window or across the screen: it dents drifts and scatters flakes. Stack three balls to build a snowman you can throw, too.", "Затисніть кнопку миші на кучугурі й зліпіть сніжку. Киньте її у вікно чи через екран: від удару лишиться вм’ятина й розлетиться сніг. Складіть три кулі одну на одну, щоб зліпити сніговика. Його теж можна кинути.", "Зажмите кнопку мыши на сугробе и слепите снежок. Бросьте его в окно или через экран: от удара останется вмятина и разлетится снег. Поставьте три шара друг на друга, чтобы собрать снеговика. Его тоже можно бросить."],
    'features.plow.title': ["A plow for your taskbar", "Снігоприбирач на панелі завдань", "Снегоуборщик на панели задач"],
    'features.plow.body': ["Call the plow from the tray menu or let it come out on its own. It clears the taskbar and knocks snowmen over. They rebuild where they fell.", "Викличте снігоприбирач із меню біля годинника або зачекайте, поки він виїде сам. Він розчистить панель завдань і зіб’є сніговиків. Вони відновляться на місці.", "Вызовите снегоуборщик из меню возле часов или дождитесь, пока он выедет сам. Он расчистит панель задач и собьёт снеговиков. Они восстановятся на месте."],
    'features.decor.title': ["Garlands, trees and gifts", "Гірлянди, ялинки й подарунки", "Гирлянды, ёлки и подарки"],
    'features.decor.body': ["Hang a garland or set out a tree and gifts. Change their colors and sizes right on the desktop and see the result as you adjust them.", "Повісьте гірлянду або поставте ялинку з подарунками. Колір і розмір прикрас можна змінювати просто на робочому столі й одразу бачити результат.", "Повесьте гирлянду или поставьте ёлку с подарками. Меняйте цвет и размер украшений прямо на рабочем столе: результат виден сразу."],
    'features.native.title': ["Pauses in fullscreen", "Пауза в повноекранному режимі", "Пауза в полноэкранном режиме"],
    'features.native.body': ["Desktop Snow is written in C++20 and draws with Direct2D, without Electron. When a game or video goes fullscreen, the overlay hides and stops drawing until you come back.", "Desktop Snow написано на C++20 із Direct2D, без Electron. Коли гра чи відео переходить у повноекранний режим, застосунок ховається й перестає малювати сніг.", "Desktop Snow написан на C++20 и рисует снег через Direct2D, без Electron. Когда игра или видео разворачивается на весь экран, оверлей скрывается и перестаёт рисовать снег."],
    'features.install.title': ["Setup or portable", "Встановлення або портативний запуск", "Установщик или портативный запуск"],
    'features.install.body': ["Use Setup and choose whether to start with Windows, or unzip the portable build and run START.cmd. The updater checks the download’s SHA-256 before installing it.", "Можна встановити програму й увімкнути запуск разом із Windows або розпакувати ZIP і запустити START.cmd. Перед встановленням оновлення програма звіряє SHA-256 файлу.", "Установите программу с запуском вместе с Windows или распакуйте ZIP и запустите START.cmd. Перед установкой обновления программа сверяет SHA-256 файла."],
    'features.settings': ["Desktop Snow settings", "Налаштування Desktop Snow", "Настройки Desktop Snow"],
    'features.alt': ["The decorations tab in Desktop Snow settings, with tools for placing and recoloring decorations", "Вкладка прикрас у налаштуваннях Desktop Snow з інструментами розміщення й заміни кольору", "Вкладка украшений в настройках Desktop Snow с инструментами размещения и смены цвета"],
    'features.caption': ["The Decorations tab in Desktop Snow", "Вкладка прикрас у Desktop Snow", "Вкладка украшений в Desktop Snow"],
    'demo.eyebrow': ["Settings", "Налаштування", "Настройки"],
    'demo.title': ["Choose how much snow falls", "Скільки снігу падатиме", "Сколько снега будет падать"],
    'demo.lead': ["Adjust how hard it snows, how deep the drifts get and whether the cursor pushes flakes aside.", "Налаштуйте силу снігопаду, висоту кучугур і те, чи розлітатимуться сніжинки від курсора.", "Настройте силу снегопада, высоту сугробов и то, будут ли снежинки разлетаться от курсора."],
    'demo.alt': ["Desktop Snow settings with sliders for snowfall and snow buildup", "Налаштування Desktop Snow з повзунками снігопаду й накопичення снігу", "Настройки Desktop Snow с ползунками снегопада и накопления снега"],
    'demo.caption': ["The settings window. A video isn’t up yet.", "Вікно налаштувань. Відео поки немає.", "Окно настроек. Видео пока нет."],
    'faq.eyebrow': ["Before downloading", "Перед завантаженням", "Перед скачиванием"],
    'faq.title': ["Common questions", "Поширені запитання", "Частые вопросы"],
    'faq.lead': ["Desktop Snow doesn’t send telemetry. The source and downloads are public on GitHub.", "Desktop Snow не надсилає телеметрію. Вихідний код і файли для завантаження відкриті на GitHub.", "Desktop Snow не отправляет телеметрию. Исходный код и файлы для скачивания открыты на GitHub."],
    'faq.source': ["View source code", "Відкрити вихідний код", "Открыть исходный код"],
    'faq.fullscreen.question': ["Will the snow cover my game or video?", "Чи буде видно сніг поверх гри або відео?", "Будет ли снег поверх игры или видео?"],
    'faq.fullscreen.answer': ["No. The overlay hides and stops drawing when a game or video goes fullscreen. Snow starts falling again when you leave fullscreen.", "Ні. Коли гра чи відео переходить у повноекранний режим, оверлей ховається й перестає малювати сніг. Вийдіть із цього режиму, і сніг знову піде.", "Нет. Когда игра или видео переходит в полноэкранный режим, оверлей скрывается и перестаёт рисовать снег. Выйдите из этого режима, и снег снова пойдёт."],
    'faq.hash.question': ["How can I check the file I downloaded?", "Як перевірити завантажений файл?", "Как проверить скачанный файл?"],
    'faq.hash.answer': ["Compare the file’s SHA-256 checksum with the one on its GitHub release page. For automatic updates, Desktop Snow checks the downloaded file itself before installing it. It doesn’t send telemetry.", "Порівняйте SHA-256 файлу з контрольною сумою на сторінці релізу GitHub. Під час автооновлення Desktop Snow сам перевіряє завантажений файл перед встановленням. Телеметрію програма не надсилає.", "Сравните SHA-256 файла с контрольной суммой на странице релиза GitHub. При автообновлении Desktop Snow сам проверяет скачанный файл перед установкой. Телеметрию программа не отправляет."],
    'faq.smartscreen.question': ["Why is Windows SmartScreen warning me?", "Чому Windows SmartScreen показує попередження?", "Почему Windows SmartScreen показывает предупреждение?"],
    'faq.smartscreen.intro': ["SmartScreen may warn about a new .exe it hasn’t seen before. Check that you got it from our GitHub Releases page and that its SHA-256 matches. If you choose to run it after checking, select", "SmartScreen може попередити про новий .exe, якого ще не знає. Перевірте, що завантажили файл з офіційної сторінки релізів на GitHub і що його SHA-256 збігається. Якщо після цього вирішите запустити файл, натисніть", "SmartScreen может предупредить о новом .exe, с которым ещё не знаком. Проверьте, что скачали файл с официальной страницы релизов на GitHub и что его SHA-256 совпадает. Если после проверки решите запустить файл, нажмите"],
    'faq.smartscreen.more': ["More info", "Докладніше", "Подробнее"],
    'faq.smartscreen.then': [", then", ", потім", ", затем"],
    'faq.smartscreen.run': ["Run anyway", "Усе одно запустити", "Выполнить в любом случае"],
    'faq.smartscreen.end': ["if that button is available.", "якщо ця кнопка з’явиться.", "если эта кнопка появится."],
    'faq.install.question': ["Which download should I use?", "Яку версію завантажити?", "Какую версию скачать?"],
    'faq.install.answer': ["Use Setup if you want Desktop Snow installed for your Windows account, with an option to start it when you sign in. For portable use, unzip the archive into its own folder and run START.cmd.", "Виберіть Setup, якщо хочете встановити Desktop Snow для свого облікового запису й мати змогу запускати його разом із Windows. Для запуску без встановлення розпакуйте архів в окрему папку й відкрийте START.cmd.", "Выберите Setup, если хотите установить Desktop Snow для своей учётной записи и включать запуск вместе с Windows. Чтобы запустить программу без установки, распакуйте архив в отдельную папку и откройте START.cmd."],
    'downloads.platform': ['Windows 10 (2004+) and 11 · x64', 'Windows 10 (2004+) і 11 · x64', 'Windows 10 (2004+) и 11 · x64'],
    'downloads.title': ['Download Desktop Snow', 'Завантажити Desktop Snow', 'Скачать Desktop Snow'],
    'downloads.direct': ['Download for Windows', 'Завантажити для Windows', 'Скачать для Windows'],
    'downloads.fallback': ['View Windows downloads', 'Переглянути завантаження для Windows', 'К загрузкам для Windows'],
    'downloads.portable': ["Portable ZIP", "Portable ZIP", "Portable ZIP"],
    'downloads.index': ['GitHub Releases', 'Релізи на GitHub', 'Релизы на GitHub'],
    'downloads.zip': ['ZIP', 'ZIP', 'ZIP'],
    'units.b': ['B', 'Б', 'Б'],
    'units.kb': ['KB', 'КБ', 'КБ'],
    'units.mb': ['MB', 'МБ', 'МБ'],
    'footer.links': ["Desktop Snow links", "Посилання Desktop Snow", "Ссылки Desktop Snow"],
    'footer.support': ["Support on Ko-fi", "Підтримати на Ko-fi", "Поддержать на Ko-fi"],
    'footer.supportStatus': ["Link not available yet", "Посилання ще немає", "Ссылки пока нет"]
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
