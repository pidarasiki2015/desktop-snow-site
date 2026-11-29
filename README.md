# desktop-snow-site

Лендинг приложения **Desktop Snow** — «Живой снег на рабочем столе».

Живой сайт: <https://pidarasiki2015.github.io/desktop-snow-site/>
Дизайн-система и приёмка: **[DESIGN.md](DESIGN.md)**

## Что на странице (этап 1, v2)

- **Header 64px** — снежинка 20px, «Возможности», GitHub, текстовый `RU / UA / EN`,
  компактная кнопка «Скачать». Никаких плашек вокруг ссылок; фон появляется на скролле.
- **Hero 100vh** — бейдж «Portable • Без установки», H1, подзаголовок и две кнопки:
  «Скачать для Windows`ZIP`» и «Версия для macOS». Внизу — тонкая стрелка вниз.
- **3D-сцена (Three.js r160, ES module + import map)** — объёмный снег 480×320
  с вмятинами от курсора (капсульный след) и снежной пылью, мягкий параллакс камеры
  (±0.25 / ±0.08), зимняя ночь: луна с кратерами, горный хребет, ели и готическая
  башня со светящимся окном — **всё из GLB-моделей Hyper3D Rodin**
  (`assets/models/`, 329–413 КБ на файл). Деформация живёт в heightmap 768×480
  (half-float или 16-бит R+G) и выравнивается за ~5 с. 1500 снежинок тремя слоями.
  На программном рендерере (без GPU) сцена автоматически упрощается.
- **`#details`** — контейнер следующего этапа с якорями `#features` и `#download`.

Композиция вдохновлена `lebrel.ai`; тексты, палитра и снег — собственные.

## Файлы

| Файл | Что внутри |
|---|---|
| `index.html` | разметка header + hero + `#details`, i18n-ключи, og/twitter-мета |
| `style.css` | токены палитры, нативные кнопки, safe-area, reduced-motion |
| `app.js` | i18n (ru/ua/en), тост macOS, состояние шапки, плавный скролл |
| `snow-hero.js` | Three.js-сцена: камера-параллакс, GLB-пейзаж, снег с деформацией, пыль, снегопад |
| `assets/models/*.glb` | Rodin-модели: `tower`, `tree-a`, `tree-b`, `ridge` (Draco + WebP) |
| `screenshots/` | реальные окна приложения (для этапа 2) |
| `DESIGN.md` | контракт визуальной системы и чек-лист приёмки |

Сборки нет: чистая статика. Внешние зависимости — Google Fonts (Inter) и unpkg
(`three@0.160.0` + `examples/jsm`, `libs/draco`). Модели лежат локально.

Тестовый режим сцены: `?still=1&debug=1` — рендер по требованию + `window.__snowHero`
(`stats()`, `drawTrail()`, `advance()`, `renderNow()`); нужен для проверки на машинах
без GPU, где непрерывный рендер вешает браузер.

## Локально

```bash
python3 -m http.server 8099 --bind 127.0.0.1
# http://127.0.0.1:8099/
```

**Кэш:** правишь `style.css` / `app.js` / `snow-hero.js` — поднимай `?v=N`
в `index.html`, иначе браузер отдаст старую копию.

Флаги:
- `?debug=1` — `window.__snowHero` (`stats()`, `maxDeform()`, `hit()`, `stampCenter()`).

Сцена грузится как ES-модуль (`<script type="module">`) и тянет Three.js с unpkg.com:
без сети остаётся CSS-фон hero (градиент + звёзды), вёрстка не ломается.

## Деплой

GitHub Pages, source = ветка `main`, корень репозитория, HTTPS enforced.
Пуш в `main` и есть публикация (сборки нет, страница обновляется за ~минуту).

```bash
git -c credential.helper= push "https://x-access-token:<твой-gh-токен>@github.com/pidarasiki2015/desktop-snow-site.git" main
```

Проверка: `gh api repos/pidarasiki2015/desktop-snow-site/pages --jq .status` = `built`
и пустой `diff` живого `index.html` с локальным.

## Скачивание приложения

Исходники и релизы: <https://github.com/pusdy40k1337/desktop-snow/releases>
