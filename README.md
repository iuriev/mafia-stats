# Mafia Stats

Статистика клубной спортивной мафии Cappuccino Mafia Club: игры с [imafia.org](https://imafia.org/club/106), архив [fiim.world](https://fiim.world/clubs/396) и игры наших игроков на [emotion.games](https://emotion.games/ua/clubs/8) (турниры и вечера клубов Rocky Mafia Club и Mafia Universe). Обзор игрока, первая ночь, соперники и партнёры, рассадка, визуализации, видео с играми и разбор игр, рейтинг клуба. На русском и украинском.

Приватные разделы видит только владелец после входа:
- **«Как прошёл год»** — итоги года игрока: лента игр, пики, роли год к году, люди, видео;
- **«Подготовка к игре»** — прогноз вечера, игры этим составом, интересные факты, советы;
- **«Спросить»** — вопросы к Claude;
- **«Ники игроков»** — к игроку imafia привязываются ники fiim и emotion.

## Как устроено

```
app/                   интерфейс: Vite 8 + React 19 + TypeScript, zustand, i18next, CSS Modules
  index.html           шаблон страницы (флаг владельца window.__OWNER__, его подменяет Worker)
  src/main.tsx         точка входа: общие стили, язык, <App/>
  src/views/<вкладка>/ публичные разделы (View.tsx + стили, словари, тесты); подключаются сами
  src/private/         «Как прошёл год», «Подготовка к игре», «Спросить», «Ники» — только владельцу
  src/lib/             расчёты без React (выборка игр, ники, маршрут, stats/ по разделам)
  src/stores/          общее состояние (zustand)
  src/components/      оболочка: боковое меню, фильтры, выбор игрока, вход, панели
  src/styles/          общие стили: fonts, tokens, base, shell, ui
  src/i18n/            переводы (ключ — русская фраза; uk.json, ru.json со склонениями)
  src/test/            фикстура данных и эталоны старого кода (golden/)
e2e/                   браузерные тесты Playwright
vite.config.ts         сборка интерфейса
site/static/           фавикон, иконки, og.png, манифест — копируются в dist/ как есть
data/imafia.json       игры и ники с imafia.org — обновляются автоматически раз в день
data/fiim.json         архив fiim.world (сентябрь 2024 — август 2026), больше не меняется
data/emotion.json      игры emotion.games: вечера клубов 8 и 50 и турниры их членов — обновляются раз в день
data/nick-overrides.json  ручные правки связей «ник fiim (или e:<id> emotion) → игрок imafia»
data/videos.json, speeches.json, analysis.json   видео клуба, речи и разборы игр
scripts/update-imafia.mjs скачивает новые игры клуба с imafia.org
scripts/update-emotion.mjs скачивает игры с emotion.games (открытый JSON API api-v1.emotion.games)
scripts/build-site.mjs    собирает сайт в dist/
scripts/build-data.mjs    склеивает data/*.json в dist/data.json и находит дубли fiim/imafia
scripts/build-videos.mjs  собирает публичную базу видео dist/videos.json
scripts/og-evening.mjs    рисует карточки вечеров (PNG для превью ссылок в Telegram) в dist/og/evening/
scripts/check-site.mjs    проверяет dist/ после сборки
worker/index.js        Cloudflare Worker: вход, приватные чанки, прокси к Claude, ошибки JS (использует модули из functions/)
worker/*.test.js       тесты сервера (Vitest, KV в памяти)
wrangler.jsonc         настройки Worker
biome.jsonc            линтер и форматтер (npm run lint / npm run format)
functions/             те же серверные функции в формате Cloudflare Pages
.github/workflows/     ежедневное обновление данных, разбор игр по видео, проверка сборки
```

**Интерфейс.** Одностраничное приложение на React. Адрес вкладки — хэш `#<вкладка>[.<аргумент>]-<p123|f45>` (`app/src/lib/route.ts`; ссылки этого вида уже разосланы, формат не меняется). Каждая вкладка — папка `app/src/views/<вкладка>/` с `View.tsx`: реестр `app/src/views/registry.ts` находит их через `import.meta.glob` и грузит лениво, отдельным чанком. Расчёты разделов — чистые функции в `app/src/lib/` (без React), компоненты только рисуют. Тяжёлый расчёт прогноза («Подготовка к игре», симуляция вечера) идёт в Web Worker (`app/src/lib/calc/` + `private/forecast/sim.worker.ts`). Общее состояние — сторы zustand в `app/src/stores/`: данные и правки ников (`data`), настройки и фильтры (`settings`, тот же JSON в localStorage `mafS2`), адрес, оглавление, ширина экрана, база видео. Правки ников хранятся в `mafOV` и на сервере, язык — в `mafLang`.

**Переводы.** i18next, ключ — русская фраза, поэтому русский работает без словаря. Украинский: общий `app/src/i18n/uk.json` и словари разделов `app/src/views/<вкладка>/uk.json`; склонения — плюралы i18next (`_one/_few/_many/_other` с `count`) в `ru.json` и `uk.json`. Украинский словарь — отдельный чанк, качается только при «Укр» (при сохранённом `mafLang=uk` — до первой отрисовки, без мигания русского). Тесты (`app/src/i18n/i18n.test.ts`, `app/src/private/i18n.test.ts`) проверяют, что у каждой фразы `t('…')` есть перевод и все формы склонения, в украинском нет ы/э/ё/ъ, а ключи не совпадают с никами. Ники не переводятся; в разметке они внутри `data-notr` — так их пропускает e2e-проверка «Укр».

**Стили.** Общие — `app/src/styles/{fonts,tokens,base,shell,ui}.css` (свой шрифт Manrope: variable woff2 из npm-пакета `@fontsource-variable/manrope`, лицензия SIL OFL в `styles/fonts/OFL.txt`, кириллица и латиница предзагружаются плагином `preload-font` в `vite.config.ts`; переменные и цвета светлой/тёмной темы через `light-dark()`, сброс, каркас, общие компоненты); стили одного раздела — CSS Modules рядом с ним (`<Раздел>.module.css`).

**Сборка.** `npm run build` (её же запускает Cloudflare) — `scripts/build-site.mjs`: чистит `dist/`, собирает интерфейс Vite (общий vendor-чанк React/i18next/zustand, чанк на вкладку, приватные чанки — в `dist/private/`), кладёт `data.json`, `videos.json`, их версии с хэшем, лёгкий список видео и файлы игр (`dist/assets/vlist-<хэш>.json`, `dist/assets/v/`), `_headers` и служебные файлы Cloudflare. `scripts/check-site.mjs` после сборки проверяет, что вне `dist/private/` нет маркеров приватного кода и что старт у посетителя (то, что качается до первой отрисовки) не больше 110 КБ gzip, а список видео — не больше 40 КБ gzip и сходится с файлами игр и `videos.json`.

**Карточка вечера.** Раздел «Карточка вечера» (`#evening.<дата>`, в меню — под «Клубом», без даты — последний вечер) показывает итоги вечера imafia: места по сумме баллов imafia (основные + дополнительные; при равенстве — больше побед, потом меньше игр), MVP — первое место, победы каждого игрока по ролям (мирный, шериф, мафия, дон) и факты вечера (только то, что случилось за этот вечер: серия побед подряд внутри вечера от 4, идеальный вечер, рекорд клуба по числу идеальных вечеров, юбилейная сотая игра; блок фактов виден, только если они есть; общие серии через несколько вечеров сюда не идут; `app/src/lib/stats/evcard.ts`). Сборка (`scripts/og-evening.mjs`, зовёт `build-site`) рисует для каждого вечера вертикальную картинку 1080×1920 (сторис Instagram; сверху и снизу по 150 px пусто — там интерфейс сторис) на русском и украинском — `dist/og/evening/<дата>-{ru,uk}.png` (satori + resvg, шрифт Manrope из `@fontsource/manrope`, кэш в `node_modules/.cache/og-evening`) — и подписи `dist/og/evening/<дата>.json`. Ссылка `/e/<дата>` (или `/e/<дата>/uk`) — это главная страница, в которую Worker подставляет og-теги вечера (`functions/_lib/og.js`), поэтому в Telegram она раскрывается карточкой; в браузере интерфейс сам переходит на `#evening.<дата>`. На странице раздела — выбор языка картинки, «Скопировать ссылку» и «Скачать картинку».

**Вход владельца.** Пароль хранится в секрете `OWNER_PASSWORD` на Cloudflare. После входа браузер получает подписанную cookie на 90 дней. Worker (`worker/index.js`) при этой cookie ставит в странице `window.__OWNER__=true` и отдаёт файлы `/private/*`; остальным — страница с `false`, а `/private/*` отвечает 404. Интерфейс владельца подгружает приватный модуль через `import()` (`loadPrivate()` в `views/registry.ts`), тот регистрирует свои разделы в реестре. Публичный код приватное статически не импортирует, поэтому у посетителя его нет ни в одном файле. Смена пароля сразу завершает все старые сессии.

> Репозиторий публичный, поэтому исходники приватных разделов видны на GitHub. Защищено то, что на сайте: приватные разделы, запросы к Claude (а значит, твои токены) и изменение связей ников. Сами данные и так публичные — с imafia.org и fiim.world.

**Кэш данных у посетителя.** Сборка кладёт копии `data.json` и `videos.json` с хэшем содержимого в имени — `dist/assets/data-<хэш>.json`, `dist/assets/videos-<хэш>.json` (`scripts/data-version.mjs`) — и вписывает их адреса в `index.html` (`window.__DATA__` и `<link rel="preload">` для data). Всё в `/assets/` отдаётся с `immutable`, поэтому браузер берёт данные из кэша без запроса, а страницу сервер отдаёт с `no-store` — после обновления данных следующий вход сразу получает новый адрес. Старые `/data.json` и `/videos.json` остаются (кэш 5 минут) для скриптов и как запасной адрес. Видео делится на части: лёгкий список `dist/assets/vlist-<хэш>.json` (`window.__DATA__.vlist`: ролики, игры, флаги речей и разбора, хэш файла игры, ~4 КБ gzip) и файлы игр `dist/assets/v/<id игры>-<хэш>.json` (`[речи, разбор]`). «Видео с играми» качает список и файлы только тех карточек, что подходят к экрану; «Разбор игры» — файл своей игры. Полную базу (`window.__DATA__.videos`) берёт только «Спросить» (речи всех игр) и запасной путь — без `__DATA__` (`npm run dev:ui`) или если список либо файл игры не загрузился (вкладка, открытая до деплоя). Проверка в браузере, включая смену данных: `npm run check:cache` при запущенном `npm run dev` (временно меняет `dist/` и возвращает обратно).

**Ошибки JS у посетителей.** `app/src/lib/errlog.ts` (подключается в `main.tsx` только в сборке, не в dev и не в тестах) ловит `error`, `unhandledrejection` и ошибки отрисовки — их перехватывает `components/ErrorBoundary.tsx` (корневой в `main.tsx` и у раздела в `Shell.tsx`: вместо белого экрана сообщение и кнопка «Перезагрузить») — и шлёт `navigator.sendBeacon` (запасной путь — `fetch keepalive`) на `POST /api/err`: сообщение, стек (до 2 КБ), адрес без query-параметров (хэш маршрута остаётся), версия сборки (имя главного чанка `index-<хэш>`), userAgent, время. Одна и та же ошибка уходит один раз за сессию вкладки, не больше 5 отправок на страницу; расширения браузера, «Script error.» и ResizeObserver отбрасываются. Сервер (`functions/api/err.js`) принимает только с этого же сайта (Origin), тело до 8 КБ, JSON с `message`; флаг «владелец» ставит сам по cookie. Пишет в тот же KV `NICKMAP` ключ `err:<ISO-время UTC>:<хэш>` на 30 дней; одинаковая ошибка — не чаще раза в час (`errd:<хэш>`), всего — не больше 50 новых записей в сутки (у каждой 3 записи KV — до 150 из 1000 бесплатных, общих с правками ников) (`errc:<дата>`). IP не сохраняется. Посмотреть (владельцу): открыть в браузере после входа `https://mafia-stats.ivan-iuriev.workers.dev/api/err` (последние 50, новые первыми; `?n=200` — больше) или `curl -H 'cookie: ms_owner=…' <адрес>/api/err`. Без входа — 401. `npm run smoke` проверяет `/api/err` и при запуске против прода оставляет запись `smoke: проверка /api/err` (не чаще раза в час).

**Обновление данных.** Workflow «Обновление данных с imafia и emotion» каждый день в 21:30, 23:00 и 03:17 UTC (вечерние запуски — чтобы игры вечера были на сайте в ту же ночь) скачивает страницы клуба, затем отдельным шагом — игры emotion.games (если emotion не ответил, шаг жёлтый, а игры imafia всё равно обновятся). Если появились новые игры, он коммитит `data/imafia.json` и `data/emotion.json`, и Cloudflare сам пересобирает сайт. Запустить вручную: вкладка Actions → workflow → Run workflow. С галочкой «Только проверить» он ничего не коммитит, а только показывает, что нашёл.

**Видео без ручного запуска.** YouTube не пускает серверы GitHub, поэтому видео разбирает Mac: планировщик macOS (`~/Library/LaunchAgents/com.iuriev.mafia-stats-videos.plist`) в 23:00 (в вечер игр) и 10:00 запускает `scripts/videos/nightly.sh`: тот сначала запускает workflow обновления imafia и ждёт его (расписание GitHub опаздывает на часы, а нарезке видео нужны игры вечера), затем — `claude -p "/update-videos"` на Sonnet (и разметка речей тоже: `SPEECH_CLI_MODEL=sonnet`), который сам коммитит и пушит. Агенту разрешены только команды из списка в `nightly.sh` (`--permission-mode dontAsk`, остальное отклоняется). Пушит задача отдельным токеном GitHub одного репозитория (Contents и Actions — запись) из связки ключей macOS: `security add-generic-password -a "$USER" -s mafia-stats-nightly -w`; обычный вход `gh` на Mac — только чтение. Логи — `~/Library/Logs/mafia-stats/`, при ошибке приходит уведомление. Если Mac спал, запуск произойдёт при пробуждении; если был выключен — при включении (`RunAtLoad`). Запись только что закончившегося эфира YouTube отдаёт не сразу: если кадры свежего видео пустые, нарезка его не записывает и разберёт в следующий запуск. Отключить: `launchctl bootout gui/$(id -u)/com.iuriev.mafia-stats-videos`.

**Разбор игр по видео.** Раздел «Видео с играми» (публичный, база — `dist/videos.json`, собирает `scripts/build-videos.mjs`; посетителю отдаётся по частям — список и файлы игр, см. «Кэш данных у посетителя») показывает речи игроков, а кнопка «Разбор игры» открывает страницу с ходом игры (выставления, голоса, уходы, ночи, вскрытия) и оценкой каждого игрока по его настоящей роли. Речи размечает ноутбук (`scripts/videos/speeches.mjs`): YouTube не отдаёт субтитры серверам GitHub. После разметки игра кладётся в очередь `data/analysis-queue/` с расшифровкой. При push очереди workflow «Разбор игр по видео» делает разбор через Claude API (секрет репозитория `ANTHROPIC_API_KEY`, до 20 игр за запуск), пишет `data/analysis.json` и убирает игру из очереди. Расшифровка каждой разобранной игры навсегда сохраняется в `data/transcripts/<игра>.txt.gz` — по ней можно переразобрать игру без YouTube. Для уже разобранных игр из кэша ноутбука: `node scripts/videos/analysis.mjs --save-transcripts`. Разобрать локально по подписке, без API: `node scripts/videos/analysis.mjs` (очередь тогда тоже чистится). Игры без звука в видео (пустая расшифровка, сейчас club-22 и club-24) помечаются в `data/speeches.json` как `nosound` и больше не размечаются; заново — `speeches.mjs --force`. Трансляции, которые ещё идут (длительность 0), не записываются и подхватываются при следующем запуске.

## Настройка Cloudflare (один раз)

Сайт работает как Cloudflare Worker со статическими файлами. Настройки лежат в `wrangler.jsonc`, код — в `worker/index.js`.

1. Панель Cloudflare → **Compute** → **Workers & Pages** → **Create application** → **Import a repository** → `iuriev/mafia-stats`.
2. Поля на шаге «Set up your application»:
   - Project name: `mafia-stats`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Preview command: `npx wrangler versions upload` (или оставить как есть)
3. **Deploy.** Сайт появится по адресу вида `mafia-stats.<аккаунт>.workers.dev`. Дальше каждый push в `main` пересобирает его сам, в том числе ежедневное обновление данных.
4. Worker → **Settings → Variables and Secrets** → **Add** (тип **Secret**):
   - `OWNER_PASSWORD` — пароль для входа;
   - `ANTHROPIC_API_KEY` — ключ с [console.anthropic.com](https://console.anthropic.com/settings/keys), нужен только для «Спросить»;
   - (необязательно) `ANTHROPIC_MODEL`, по умолчанию `claude-sonnet-5-5`.

   Секреты начинают работать сразу, пересобирать не нужно.
5. Правки ников, сделанные на сайте, хранятся на сервере в Workers KV `mafia-stats-nickmap` (привязка `NICKMAP` в `wrangler.jsonc`) и видны с любого устройства. Локально `npm run dev` использует свою копию KV в `.wrangler/state`.

Папка `functions/` — тот же сервер в формате Cloudflare Pages: если проект создан как Pages, он работает без изменений. Сборка: `npm run build`, папка `dist`.

## Локальный запуск

```bash
npm install
cp .dev.vars.example .dev.vars   # впиши пароль (и ключ Anthropic, если нужен «Спросить»)
npm run vars:save && rm .dev.vars  # macOS: значения уходят в связку ключей, в папке их не остаётся (см. ниже)
npm run dev                      # сборка + Worker на http://localhost:8788 — как на проде;
                                 #   порт занят — ошибка; из другой папки (worktree) — DEV_PORT=8789 npm run dev,
                                 #   та же переменная для dev:ui, smoke, e2e, screens и check:cache
npm run dev:ui                   # Vite на http://localhost:5173 с горячей перезагрузкой (рядом с npm run dev:
                                 #   /api, /data.json, /videos.json идут на :8788); порт занят — ошибка,
                                 #   из другой папки (worktree) — UI_PORT=5174 npm run dev:ui
npm run deploy                   # собрать и задеплоить вручную (нужен npx wrangler login)
```

**Секреты не в папке (macOS).** Файл `.dev.vars` читает любая программа, запущенная в проекте, в том числе агент.
`npm run vars:save` кладёт его содержимое в связку ключей одной записью `mafia-stats-dev-vars`; после этого файл
удаляют, а `npm run dev`, `npm run smoke` и `npm run e2e` берут значения из связки (`scripts/dev-vars.mjs`). На каждое
чтение нужен отпечаток (Touch ID): его спрашивает программа из `scripts/dev-vars-touchid.swift`, которую `vars:save`
собирает сам (нужны Xcode Command Line Tools). Окно «security wants to use…» с паролем значит, что запись читает
чужая программа: нажать Deny. Поправить значения:
`npm run vars:restore`, правка, `npm run vars:save`, `rm .dev.vars`. Пока файл `.dev.vars` на месте, всё работает
по-старому, из него.

Node ≥ 22.12 (`.node-version`).

## Проверки и тесты

- `npm run check` — `npm run lint`, сборка, `tsc` (приложение и e2e), тесты разбора видео (`npm run test:videos`: `scripts/videos/*.test.mjs` на `node:test`), Vitest с проверкой порога покрытия (`npm run coverage`) и `check-site`. То же проверяет CI (`check.yml`, на push в `main`, на каждый PR и после коммитов бота с данными и разборами) отдельными задачами: «Линтер и типы», «Тесты», «Сборка», затем «E2E в браузере». Последняя задача, «Деплой» (только `main`), переносит проверенный коммит в ветку `production`, которую выливает Cloudflare Workers Builds (Settings → Build → Branch control → production branch); красный CI прод не меняет.
- `npm run lint` — [Biome](https://biomejs.dev) (`biome.jsonc`): линтер (рекомендуемые правила + домен React: правила хуков) и проверка форматирования; `npm run format` — отформатировать. Biome, а не ESLint + Prettier: typescript-eslint не поддерживает TypeScript 7. Стиль — одинарные кавычки, точки с запятой, запятые в конце, ширина 160. Не проверяются `data/`, эталоны `app/src/test/golden/`, `scripts/legacy-golden.mjs` (дословные куски старого кода), JSON и Markdown. Выключенные правила перечислены в `biome.jsonc` с причинами; единичное исключение — `// biome-ignore <правило>: причина`. Коммит массового форматирования записан в `.git-blame-ignore-revs` (`git config blame.ignoreRevsFile .git-blame-ignore-revs`).
- `npm test` — только Vitest (`app/src/**/*.test.ts(x)` и тесты сервера `worker/*.test.js`, jsdom, пояс Europe/Kyiv):
  - **расчёты** — `app/src/lib/**`, `app/src/private/lib/**`. Перенесённые из старого интерфейса сверяются с эталонами `app/src/test/golden/*.json` на зафиксированной выборке данных `app/src/test/fixtures/data.json`. Эталоны посчитал старый код (`site/index.html` и `site/private.js` коммита `7c6ca1e`, из рабочей копии удалены): `node scripts/legacy-golden.mjs` берёт его через `git show 7c6ca1e:…` и выполняет в `node:vm` (`--out <папка>` — записать в другую папку для сверки, `--fixture` — пересобрать выборку из `data/`); эталон «Спросить» (`golden/ask.json`) — `UPDATE_GOLDEN=1 npx vitest run app/src/private/ask/lib.test.ts`. Комментарии «перенос из site/…» в коде ссылаются на тот же коммит;
  - **компоненты** — Testing Library: разделы рендерятся на выборке, проверки по ролям и тексту, не по классам;
  - **переводы** — см. «Переводы».
- `npm run coverage` — Vitest с покрытием (v8): сводка в консоли, HTML-отчёт в `coverage/index.html` (в git не попадает). Пороги — в `vite.config.ts` (`test.coverage.thresholds`): общие и повышенные для расчётов `app/src/lib/**`, `app/src/private/lib/**`; ниже порога — `npm run check` и CI падают. Не считаются тесты, `app/src/test/**`, `main.tsx`, `*.d.ts`, `*.worker.ts`. Добавили тесты и покрытие выросло — поднимите пороги.
- **Перед коммитом** ([lefthook](https://lefthook.dev), `lefthook.yml`): Biome по файлам коммита (без исправления), `tsc` (приложение и e2e) и Vitest только по тестам, связанным с файлами из коммита (`vitest related`; тесты переводов — всегда), без сборки, `dist/` и e2e. Обычно 2–6 с (правка общего модуля вроде `lib/format.ts` тянет большую часть тестов, правка `vite.config.ts` — все, ~8 с); коммит без кода — мгновенно. Хуки ставятся сами при `npm install`/`npm ci` (при `CI=true` — нет; вручную — `npx lefthook install`). Проверяется рабочая копия, поэтому чужие несохранённые правки в той же папке тоже могут уронить хук. Обойти один раз: `LEFTHOOK=0 git commit …` (или `git commit --no-verify`); запустить вручную: `npx lefthook run pre-commit`.
- **Dependabot** (`.github/dependabot.yml`): по понедельникам в 09:00 по Киеву PR в `main` для npm и GitHub Actions. Минорные и патчи — одним PR на группу (React-экосистема, Vite/Vitest/TypeScript, Playwright, прочие dev, прочие prod, Actions), мажорные — отдельными PR; не больше 5 открытых PR на экосистему. Каждый PR проходит `check.yml`; сливать вручную, после зелёной проверки.
- `npm run e2e` — Playwright (chromium): все вкладки, посетитель и владелец, 1280 и 390 px, «Укр». Берёт уже запущенный `:8788` (другой порт — `DEV_PORT`) или сам поднимает `npm run dev`; другой адрес — `E2E_URL=<адрес> npm run e2e`. Пароль владельца — из `OWNER_PASSWORD` или `.dev.vars`, без него тесты владельца пропускаются.
- `npm run smoke` — проверить запущенный сайт: вход, закрытость приватной части, данные (`node scripts/smoke.mjs <адрес>` — любой адрес, например прод).
- `npm run screens -- shoot <папка>` / `npm run screens -- diff <до> <после>` — скриншоты всех вкладок (1280 и 390 px, светлая и тёмная тема, посетитель и владелец) и попиксельное сравнение — когда вид не должен измениться.
- `npm run check:cache` — кэш данных у посетителя в браузере (см. выше).
- `npm run data:check` — проверить, что нового на imafia, ничего не записывая.
- `npm run data:update` — скачать новые игры в `data/imafia.json`.
- `npm run data:emotion` — скачать игры emotion.games в `data/emotion.json` (`data:emotion:check` — только показать; `node scripts/update-emotion.mjs --full` — перекачать всё, ~4 минуты).

**emotion.games.** Берутся все вечера клубов Rocky Mafia Club (8) и Mafia Universe (50) и игры турниров, где сидел хотя бы один член этих клубов. Игрок emotion — по `profile_id`; в `data.json` его место — `-(1000000 + profile_id)`, ники — `EP`, автоматическая связь с uid imafia — `EM` (только члены клубов, ник совпал с ником imafia или с точно связанным ником fiim), число игр и период — `ES`. Страница «Ники игроков» построена от игрока imafia: в его строке — ник fiim и игрок emotion; если связи нет, сайт предлагает самый похожий свободный ник (без приписок вроде «VN»), и он не учитывается, пока владелец не нажмёт «Подтвердить»; «Изменить» — выбор из списка (сверху похожие). Ручная связь emotion — правка `e:<profile_id>`. Игрок emotion без связи — гость: сидит за столом, но в выбор игрока, рейтинг клуба, соперников, рекорды и сравнение не попадает; игру, где за столом одни гости, сайт не учитывает. Доп. баллы — всё сверх балла за победу без турнирного коэффициента (плюсы − штрафы + «core five», как у imafia и fiim, где лучший ход тоже входит в доп.); лучшего хода (сколько чёрных угадано) emotion не отдаёт. Источники в фильтре выбираются в любом сочетании (`mafS2.src`: `all` или буквы `i`, `f`, `e`); дубль fiim отбрасывается, только если выбран и imafia. По умолчанию выбраны imafia и fiim (`if`), emotion включается вручную; сохранённое до emotion `all` (без `mafS2.srcv`) читается как `if`. Выбор игрока (список и число игр) тоже идёт по фильтрам «Источник» и «Период»; юбилеи в «Подготовке к игре» — тоже. Отчёты по вечерам и карточки вечеров — только imafia.

## Работа с Claude Code и Cursor

- `CLAUDE.md` — правила проекта для Claude Code; `AGENTS.md` — то же для Cursor.
- `.claude/settings.json` — разрешённые команды проверки; запрещены ручной деплой и чтение `.dev.vars`.
- Команды: `/check` — полная проверка перед сдачей, `/update-data` — скачать новые игры, `/update-videos` — разобрать новые видео, `/add-text` — новый текст на двух языках.

## Дальше

Список задач — `docs/backlog.md`.
