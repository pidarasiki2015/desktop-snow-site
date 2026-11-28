# desktop-snow-site

Лендинг приложения **Desktop Snow** — «Живой снег на вашем рабочем столе».

Живой сайт: <https://pidarasiki2015.github.io/desktop-snow-site/>
Дизайн-система и приёмка: **[DESIGN.md](DESIGN.md)**

## Что на странице сейчас (этап 1)

- **Header 64px** — логотип-снежинка, «О программе», GitHub, RU/UA/EN, стеклянная
  кнопка «Скачать»; на скролле включается размытый фон.
- **Hero 100vh** — эмблема, H1, стеклянная капсула «Windows 10/11 • Portable ZIP •
  Нативный C++» с главным CTA, две пилюли (глубина следа и «Версия для macOS»),
  подсказка о скролле у нижней кромки.
- **Снежное поле на Canvas** — перспективный heightmap: под курсором остаются
  вмятины с валиком вытесненного снега, за 4–6 секунд следы заметает; поверх —
  3 слоя снегопада и редкие искры.
- **`#details`** — контейнер следующего этапа с якорями `#features` и `#download`.

Композиция вдохновлена `lebrel.ai` (прозрачная шапка, центральный стек, интерактивный
фон); тексты, палитра и поле — собственные.

## Файлы

| Файл | Что внутри |
|---|---|
| `index.html` | разметка header + hero + `#details`, i18n-ключи, og/twitter-мета |
| `style.css` | токены палитры, стекло, адаптив, safe-area, reduced-motion |
| `app.js` | i18n (ru/ua/en), пилюля глубины, тост macOS, состояние шапки, скролл |
| `snow-hero.js` | снежное поле: heightmap, следы, заметание, снегопад, искры |
| `screenshots/` | реальные окна приложения (пригодятся на этапе 2) |
| `DESIGN.md` | контракт визуальной системы и чек-лист приёмки |

Сборки нет: чистая статика, единственная внешняя зависимость — Google Fonts (Inter).

## Локально

```bash
python3 -m http.server 8099 --bind 127.0.0.1
# открыть http://127.0.0.1:8099/
```

Кэш правится вручную: при правке `style.css` / `app.js` / `snow-hero.js` поднимай
`?v=N` в `index.html`, иначе браузер отдаст старую копию.

Отладка поля: `?debug=1` добавляет `window.__snowHero` (`stats()`, `probe()`,
`bench()`, `preset('light'|'medium'|'deep')`, `stampAt(x, y)`).

## Деплой

GitHub Pages, source = ветка `main`, корень репозитория, HTTPS enforced.
Пуш в `main` — и есть публикация (сборки нет, страница обновляется за ~минуту).

```bash
git -c credential.helper= push https://x-access-token:$(cat ~/.gh_token)@github.com/pidarasiki2015/desktop-snow-site.git main
```

Проверка: `gh api repos/pidarasiki2015/desktop-snow-site/pages --jq .status` = `built`,
и `diff` живого `index.html` с локальным пуст.

## Скачивание приложения

Исходники и релизы: <https://github.com/pusdy40k1337/desktop-snow/releases>
