# desktop-snow-site

Лендинг приложения **Desktop Snow** — «Живой снег на рабочем столе».

Живой сайт: <https://pidarasiki2015.github.io/desktop-snow-site/>
Дизайн-система и приёмка: **[DESIGN.md](DESIGN.md)**

## Что на странице (этап 10: PBR-снег и реальные тени)

- **Header 64px** — снежинка 20px, «Возможности», GitHub, текстовый `RU / UA / EN`,
  компактная кнопка «Скачать». Никаких плашек вокруг ссылок; фон появляется на скролле.
- **Hero 100vh** — бейдж «Portable • Без установки», H1, подзаголовок и две кнопки:
  «Скачать для Windows`ZIP`» и «Версия для macOS». Внизу — тонкая стрелка вниз.
- **3D-сцена (Three.js r160, ES module + import map)** — снег 240×160 с плотностью вершин
  у камеры, **симуляция следа на GPU** (FBO ping-pong 512×512 HalfFloat, капсульный след
  с затуханием ~3.4 с), курсор считается аналитически (Raycaster не используется),
  мягкий параллакс (±0.25 / ±0.08), трёхчетвертной лунный свет + fill и статичные тени
  (PCFSoft, карта 1024², `autoUpdate = false`), дымка на горизонте (`FogExp2 0.017`).
  Многослойный пейзаж: **скала** `cathedral-cliff.glb` с собором на вершине
  `gothic-cathedral.glb` (400 000 тр., тёплый свет только в окнах), сплошной **горный хребет**
  `mountain-range.glb` (4 клона на z −84…−93), **34 ели** `snow-pine-a/b.glb` в 6 `InstancedMesh`
  (дальний ряд силуэтов + группы слева/справа) и **12 валунов** `snow-rocks.glb`.
  Снег — **`MeshStandardMaterial` + `onBeforeCompile`** (рельеф из heightmap, нормали следа,
  микрорельеф кристаллов, искры), `receiveShadow`, тени 2048² PCFSoft: ели реально отбрасывают
  длинные тени на сугробы. Края heightmap защищены `edgeMask` и клампом штампов `[0.02, 0.98]`,
  периметр 2 текселя всегда 0 — на боковых склонах нет вертикальных полос. Фонарь, валуны и изгородь из сцены убраны; утёс с собором глубже
  и обсажен елями, за ним `ridge.glb`. Лес — 67 елей в 18 `InstancedMesh`.
  Свет: `HemisphereLight 0.15`, луна `#d8ebff / 2.8` из `(−34,15,−18)`, `FogExp2(#071120, 0.019)`.
  Бюджет: 108 draw call, 6 501 152 треугольника.
- **`#details`** — контейнер следующего этапа с якорями `#features` и `#download`.

Композиция вдохновлена `lebrel.ai`; тексты, палитра и снег — собственные.

## Файлы

| Файл | Что внутри |
|---|---|
| `index.html` | разметка header + hero + `#details`, i18n-ключи, og/twitter-мета |
| `style.css` | токены палитры, нативные кнопки, safe-area, reduced-motion |
| `app.js` | i18n (ru/ua/en), тост macOS, состояние шапки, плавный скролл |
| `snow-hero.js` | Three.js-сцена: камера-параллакс, GLB-пейзаж, снег с деформацией, пыль, снегопад |
| `assets/models/*.glb` | в сцене: `gothic-cathedral` (400 000 тр., 2.40 МБ), `cathedral-cliff` (200 000 тр., 1.04 МБ), `snow-pine-a/b` (по 80 000 тр., 1.10/0.93 МБ), `mountain-range` (120 000 тр., 0.67 МБ), `gothic-lantern` (60 000 тр., 0.38 МБ) — Draco + WebP 1024, без simplification. Не используются: `snow-rocks`, `snow-fence`, `ridge`, `tower`, `tree-a`, `tree-b` |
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
