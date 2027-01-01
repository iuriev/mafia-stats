# CLAUDE.md

Инструкции для Claude Code; для Cursor есть `AGENTS.md`, он ссылается сюда. **Здесь только правила.**
Как всё устроено подробно — в `README.md`.

## Проект

Сайт статистики спортивной мафии клуба Cappuccino Mafia Club (Винница) для Ивана (ник KHARKIV,
uid 5686 на imafia.org). Игры с imafia.org (с 14.08.2026, обновляются автоматически), архив
fiim.world (09.2024–08.2026, заморожен) и игры наших игроков на emotion.games (турниры и вечера клубов 8 и 50,
обновляются автоматически; в общей статистике игрока, не в отчётах по вечерам). Интерфейс на русском и украинском, мобильная версия.
Публичные разделы (включая «Видео с играми» и «Разбор игры») видны всем; «Как прошёл год», «Подготовка к игре», «Спросить»,
«Ники» — только владельцу после входа.

Прод: https://mafia-stats.ivan-iuriev.workers.dev — Cloudflare Worker (`wrangler.jsonc`), Workers Builds
собирает и деплоит ветку `production`; её двигает `check.yml` (задача «Деплой») после зелёных проверок `main`.

## Где что лежит

| Путь | Что там |
| --- | --- |
| `app/` | интерфейс: Vite 8 + React 19 + TypeScript, zustand, i18next, CSS Modules; `app/index.html` — шаблон страницы |
| `app/src/views/<вкладка>/` | публичные разделы: `View.tsx` подключается сам (`import.meta.glob`, папка = имя вкладки), рядом стили `*.module.css`, словари `uk.json`/`ru.json`, тесты |
| `app/src/private/` | «Как прошёл год», «Подготовка к игре», «Спросить», «Ники» — свои стили, словари, воркеры; собираются только в `dist/private/` |
| `app/src/lib/` | расчёты без React: выборка, ники, маршрут, `stats/` — по разделам (с golden-тестами) |
| `app/src/stores/` | общее состояние (zustand): данные, настройки `mafS2`, маршрут, оглавление, видео |
| `app/src/components/`, `hooks/` | оболочка (боковое меню, фильтры, выбор игрока, вход) и общие куски |
| `app/src/styles/` | общие стили `tokens`, `base`, `shell`, `ui` |
| `app/src/i18n/` | i18next: общий `uk.json`, `ru.json` (склонения), загрузка «Укр» по требованию |
| `app/src/test/` | фикстура данных и эталоны старого кода `golden/*.json` |
| `e2e/`, `playwright.config.ts` | Playwright: посетитель и владелец, 1280 и 390 px, «Укр» |
| `vite.config.ts` | сборка: корень `app/`, статика `site/static/`, приватные чанки → `dist/private/`, vendor-чанк |
| `site/static/` | фавикон, иконки, `og.png`, манифест — копируются в `dist/` как есть |
| `worker/index.js` | Worker: флаг владельца в странице, og-теги вечера для `/e/<дата>[/uk]` (`functions/_lib/og.js`), `/private/*` только владельцу, `/api/*`, отдача статики |
| `functions/` | общие модули сервера (`_lib/auth.js`, `api/*.js`); тот же сервер в формате Pages Functions |
| `functions/api/err.js`, `app/src/lib/errlog.ts` | ошибки JS посетителей → KV `NICKMAP` (`err:*`, 30 дней); смотреть владельцу — `GET /api/err`; тесты сервера — `worker/*.test.js` |
| `data/imafia.json` | игры и ники imafia — **пишет только** `scripts/update-imafia.mjs` |
| `data/fiim.json` | архив fiim — не менять без явной просьбы |
| `data/emotion.json` | игры emotion.games — **пишет только** `scripts/update-emotion.mjs` |
| `data/nick-overrides.json` | ручные связи «ник fiim или `e:<profile_id>` emotion → uid imafia» (`null` = отвязать) |
| `data/analysis.json` | разборы игр по видео — пишет только `scripts/videos/analysis.mjs` |
| `data/transcripts/` | расшифровки игр (`<игра>.txt.gz`, субтитры YouTube + Whisper) — хранятся навсегда, не удалять |
| `scripts/` | `build-site` (dist), `build-data` (data.json, дубли), `build-videos` (videos.json), `og-evening` (карточки вечеров `dist/og/evening/`), `data-version` (хэши данных для кэша), `check-site` (проверка dist), `smoke`, `screens`, `check-data-cache`, `update-imafia`, `update-emotion`, `legacy-golden` (эталоны), `videos/` |
| `.github/workflows/` | `update-data.yml` — imafia и emotion ежедневно 21:30, 23:00 и 03:17 UTC; `analysis.yml` — разбор игр из `data/analysis-queue/` через Claude API; `check.yml` — сборка, тесты и e2e на push |

Формат `dist/data.json`: `{PL:{uid:ник}, FN:[ники fiim], FM:{ник fiim:[uid,метод]}, FS, EP:{id emotion:ник}, EM:{id:[uid,метод]}, ES, G:[игры], ME, OV, updated}`;
игра — `[id, 'i'|'f'|'e', вид, номер, 'YYYY-MM-DD', 1 город|2 мафия|0 ничья, места, id_дубля|0]`;
место — `[uid или -(индекс в FN+1) или -(1000000+id emotion), роль 1 мирный|2 шериф|3 мафия|4 дон, баллы, доп, убит_первым, лучший_ход]`.
Игрок emotion без связи с нашими — «гость»: в списки игроков не попадает (`isGuest`), игры из одних гостей не считаются.

## Команды

```bash
npm run check        # lint + сборка + typecheck + vitest + check-site (приватное в публичном, размер старта)
npm run lint         # Biome: линтер + проверка форматирования (biome.jsonc)
npm run format       # Biome: отформатировать всё
npm run dev          # сборка + локальный Worker на :8788 (нужен .dev.vars, см. .dev.vars.example). Порт занят — ошибка; из другой папки (worktree) — DEV_PORT=8789, та же переменная для dev:ui, smoke, e2e, screens, check:cache
npm run dev:ui       # Vite на :5173 с горячей перезагрузкой; /api, /data.json, /videos.json — с :8788. Порт занят — ошибка; из другой папки (worktree) — UI_PORT=5174 npm run dev:ui
npm run coverage     # Vitest с покрытием и порогами (их проверяет и npm run check); отчёт — coverage/index.html
npm run smoke        # проверки запущенного сайта; можно передать адрес: node scripts/smoke.mjs <url>
npm run e2e          # Playwright; берёт запущенный :8788 (или DEV_PORT) либо поднимает npm run dev; из worktree — всегда со своим DEV_PORT
npm run screens -- shoot <папка> / diff <до> <после>   # скриншоты всех вкладок и попиксельное сравнение
npm run check:cache  # кэш данных у посетителя в браузере (при запущенном dev; временно меняет dist/)
npm run data:check   # что нового на imafia, ничего не записывая
npm run data:emotion # скачать игры emotion.games (data:emotion:check — только показать)
```

## Жёсткие правила

- **Коммит и push — только когда Иван попросил.** Покажи, что изменилось, и жди. Push в `main`
  уходит в прод, как только пройдёт `check.yml` (3–5 минут). Ветку без просьбы не создавать.
- **Деплой только через push в `main`** (`check.yml` → ветка `production` → Workers Builds). `wrangler deploy` руками
  не запускать, в `production` руками не пушить. CI красный — прод остаётся на прошлой версии.
- **Секреты только в Cloudflare** (`OWNER_PASSWORD`, `ANTHROPIC_API_KEY` — тип Secret). Никогда не класть их
  в код, `wrangler.jsonc` (`vars`), README или коммит. `.dev.vars` в git не попадает — не читать его без нужды.
  Обычные переменные из панели стираются при следующем деплое — только Secret.
- **Приватный код не должен попасть к посетителю.** Всё, что относится к «Подготовке к игре», «Спросить» и
  «Ники», — только в `app/src/private/` (включая словари `private/**/uk.json`, стили `*.module.css`, воркеры).
  Из публичного кода `app/src/private/` статически не импортировать: приватный модуль подключается только
  `loadPrivate()` (`views/registry.ts`) и сам регистрирует разделы и функции в реестре (`registerViews`,
  `privateHooks`); публичный код зовёт приватное только оттуда и с проверкой, что оно есть (у посетителя модуля нет).
  «Видео» и «Разбор» публичные: `app/src/views/{videos,analysis}/`, база — `dist/videos.json`.
  `scripts/check-site.mjs` ловит маркеры приватного кода вне `dist/private/`.
  Метку `/*@@OWNER@@*/false` в `app/index.html` не трогать — её заменяет Worker.
- **Каждая новая русская фраза интерфейса — сразу с украинским переводом** в `uk.json`: общий —
  `app/src/i18n/uk.json`, фразы раздела — `app/src/views/<вкладка>/uk.json`, приватные — `app/src/private/**/uk.json`.
  Ключ — сама русская фраза (`t('Победа города')`). Фразы с числом — плюральные формы `_one/_few/_many/_other`
  с `count` в `ru.json` и `uk.json` (подстановки — `{{…}}`). Ники в разметке — внутри `data-notr` (так их
  пропускает e2e-проверка «Укр»). Тесты i18n в `npm run check` ловят пропуски, ы/э/ё/ъ в украинском и
  совпадения с никами.
- **Ники игроков не переводятся и не правятся.** Словарь не должен совпадать ни с одним ником.
- **Общее состояние — только zustand** (`app/src/stores/`, у приватной части — свои сторы рядом с ней).
  Никаких `createContext`, `useSyncExternalStore` или самописных списков подписчиков для общего состояния;
  локальный `useState` внутри одного компонента — можно.
- **Стили.** Общие — глобальные `app/src/styles/{fonts,tokens,base,shell,ui}.css`, подключаются в `main.tsx` в этом
  порядке: fonts — свой Manrope (`@fontsource-variable/manrope`, Google Fonts не подключать); tokens — переменные и цвета (`light-dark()`); base — сброс, шрифт, поля, фокус; shell — каркас;
  ui — компоненты, которые встречаются в двух и более разделах. Стили одного раздела — CSS Modules рядом:
  `views/<раздел>/<Раздел>.module.css`, приватные — `app/src/private/**/*.module.css`; импорт
  `import css from './X.module.css'`. Общие классы и `#id` внутри модуля — через `:global(...)`, у каждого правила
  модуля свой локальный класс. Модули грузятся после глобальных — та же специфичность перебивает.
- **Тесты.** Расчёты — Vitest, для перенесённых из старого кода — сверка с golden-эталонами
  (`app/src/test/golden/`, эталоны не править руками). UI — Testing Library по ролям и тексту; e2e — Playwright
  по ролям и тексту. Ни там, ни там не искать по классам CSS Modules (только роли, текст, `id`, `data-*`).
- **Линтер и форматтер — Biome** (`biome.jsonc`, не ESLint/Prettier): код форматировать `npm run format`, ошибки линтера
  исправлять; правило мешает стилю проекта — выключить в `biome.jsonc` с причиной, единичное исключение — `// biome-ignore …: причина`.
- **Перед каждым коммитом lefthook** запускает Biome по файлам коммита, typecheck и Vitest по связанным тестам (несколько секунд, без сборки).
  Упал — исправить, а не обходить. `LEFTHOOK=0 git commit …` — только если ошибка в чужой незаконченной правке
  в той же папке, и сказать об этом Ивану. Хук смотрит рабочую копию, а не только индекс.
- **Пороги покрытия** — в `vite.config.ts` (`test.coverage.thresholds`). Не понижать ради зелёной проверки —
  дописать тесты. Расчёты (`app/src/lib/**`, `app/src/private/lib/**`) — выше 97% по строкам.
- **PR от Dependabot** (по понедельникам, в `main`) сливать только после зелёного `check.yml`; `vitest` и
  `@vitest/coverage-v8` обновлять вместе.
- **Размер старта:** `check-site` держит предел gzip того, что посетитель качает до первой отрисовки
  (сейчас 110 КБ). Не поднимать без причины — тяжёлое грузить лениво (чанк вкладки, `import()`).
- **`data/imafia.json` и `data/emotion.json` руками не править** — только `npm run data:update`, `npm run data:emotion` или workflow. Игры никогда не удаляются.
  После изменения разбора — `npm run data:check`: все известные игры должны выйти «без изменений».
- **Термины клуба:** номер за столом — «слот»; место в итоговой таблице вечера — «место».
  Красная команда — «город», чёрная — «мафия».
- **Факты и советы — только то, что отличает игрока от него самого** или пару игроков; сравнение
  «игрок против среднего по клубу» Иван счёл неинтересным. Показывать только статистически заметное.
- **Мобильная версия обязательна**: фильтры живут в боковом меню, все вкладки и разделы видны без
  горизонтальной прокрутки. Любой новый UI проверять на ширине 360–400 px.

## Перед тем как сказать «готово»

1. `npm run check` — без ошибок.
2. `npm run dev` + `npm run smoke` — «всё в порядке».
3. `npm run e2e` — зелёный.
4. Для изменений интерфейса — открыть страницу в браузере (Playwright) на 1280 и на 390/360 px, как
   посетитель и как владелец, без ошибок в консоли; для текста — переключить «Укр».
5. Если вид не должен меняться (рефакторинг, перенос стилей) — `npm run screens -- shoot` до и после
   и `diff` — 0 отличий.

## Дальше

Список задач — `docs/backlog.md`.
