# desktop-snow-site

Лендинг приложения **Desktop Snow** — «Живой снег на рабочем столе».

Живой сайт: <https://pidarasiki2015.github.io/desktop-snow-site/>
Дизайн-система и приёмка: **[DESIGN.md](DESIGN.md)**

## Что на странице (этап 1, v2)

- **Header 64px** — снежинка 20px, «Возможности», GitHub, текстовый `RU / UA / EN`,
  компактная кнопка «Скачать». Никаких плашек вокруг ссылок; фон появляется на скролле.
- **Hero 100vh** — бейдж «Portable • Без установки», H1, подзаголовок и две кнопки:
  «Скачать для Windows`ZIP`» и «Версия для macOS». Внизу — тонкая стрелка вниз.
- **Снежное поле (WebGL2)** — перспективный heightmap в текстуре `R16F` с `LINEAR`:
  под курсором остаются вмятины с валиком вытесненного снега, за ~5 секунд следы
  заметает. Процедурные заструги, лунный свет, искры и туман — всё в GLSL-шейдере.
  Снегопад — отдельная 2D-канва с мягкими спрайтами.
  Без WebGL — гладкий Canvas2D-fallback (тот же heightmap, билинейная выборка).
- **`#details`** — контейнер следующего этапа с якорями `#features` и `#download`.

Композиция вдохновлена `lebrel.ai`; тексты, палитра и снег — собственные.

## Файлы

| Файл | Что внутри |
|---|---|
| `index.html` | разметка header + hero + `#details`, i18n-ключи, og/twitter-мета |
| `style.css` | токены палитры, нативные кнопки, safe-area, reduced-motion |
| `app.js` | i18n (ru/ua/en), тост macOS, состояние шапки, плавный скролл |
| `snow-hero.js` | WebGL-поле: симуляция heightmap, шейдер, снегопад, 2D-fallback |
| `screenshots/` | реальные окна приложения (для этапа 2) |
| `DESIGN.md` | контракт визуальной системы и чек-лист приёмки |

Сборки нет: чистая статика, единственная внешняя зависимость — Google Fonts (Inter).

## Локально

```bash
python3 -m http.server 8099 --bind 127.0.0.1
# http://127.0.0.1:8099/
```

**Кэш:** правишь `style.css` / `app.js` / `snow-hero.js` — поднимай `?v=N`
в `index.html`, иначе браузер отдаст старую копию.

Флаги:
- `?debug=1` — `window.__snowHero` (`stats()`, `mode()`, `freeze()`, `bench`-подобные хуки);
- `?nogl` — принудительно Canvas2D-fallback (проверка без WebGL).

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
