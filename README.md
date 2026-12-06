# Mafia Stats

Статистика клубной спортивной мафии Cappuccino Mafia Club: игры с [imafia.org](https://imafia.org/club/106) и архив [fiim.world](https://fiim.world/clubs/396). Обзор игрока, первая ночь, соперники и партнёры, рассадка, визуализации, видео с играми и разбор игр, рейтинг клуба. На русском и украинском.

Приватные разделы видит только владелец после входа:
- **«Подготовка к игре»** — прогноз вечера, игры этим составом, интересные факты, советы;
- **«Спросить»** — вопросы к Claude;
- **«Ники imafia ↔ fiim»**.

## Как устроено

```
site/index.html        приложение (одна страница, без сборщика — этап 1)
site/private.js        код приватных разделов: отдаётся только владельцу, прямого URL нет
data/imafia.json       игры и ники с imafia.org — обновляются автоматически раз в день
data/fiim.json         архив fiim.world (сентябрь 2024 — август 2026), больше не меняется
data/nick-overrides.json  ручные правки связей «ник fiim → игрок imafia»
scripts/update-imafia.mjs скачивает новые игры клуба с imafia.org
scripts/build-data.mjs    склеивает data/*.json в dist/data.json и находит дубли fiim/imafia
scripts/build-site.mjs    собирает сайт в dist/
worker/index.js        Cloudflare Worker: вход, приватный код, прокси к Claude (использует модули из functions/)
wrangler.jsonc         настройки Worker
functions/             те же серверные функции в формате Cloudflare Pages
.github/workflows/     ежедневное обновление данных и проверка сборки
```

**Вход владельца.** Пароль хранится в секрете `OWNER_PASSWORD` на Cloudflare. После входа браузер получает подписанную cookie на 90 дней. Worker (`worker/index.js`) вставляет приватный код в страницу только при этой cookie. Остальные получают страницу без приватных разделов, а `/private/*` для них отвечает 404. Смена пароля сразу завершает все старые сессии.

> Репозиторий публичный, поэтому исходники приватных разделов видны на GitHub. Защищено то, что на сайте: приватные разделы, запросы к Claude (а значит, твои токены) и изменение связей ников. Сами данные и так публичные — с imafia.org и fiim.world.

**Кэш данных у посетителя.** Сборка кладёт копии `data.json` и `videos.json` с хэшем содержимого в имени — `dist/assets/data-<хэш>.json`, `dist/assets/videos-<хэш>.json` (`scripts/data-version.mjs`) — и вписывает их адреса в `index.html` (`window.__DATA__` и `<link rel="preload">` для data). Всё в `/assets/` отдаётся с `immutable`, поэтому браузер берёт данные из кэша без запроса, а страницу сервер отдаёт с `no-store` — после обновления данных следующий вход сразу получает новый адрес. Старые `/data.json` и `/videos.json` остаются (кэш 5 минут) для скриптов и как запасной адрес. Проверка в браузере, включая смену данных: `npm run check:cache` при запущенном `npm run dev` (временно меняет `dist/` и возвращает обратно).

**Обновление данных.** Workflow «Обновление данных с imafia» каждый день в 21:30, 23:00 и 03:17 UTC (вечерние запуски — чтобы игры вечера были на сайте в ту же ночь) скачивает страницы клуба. Если появились новые игры, он коммитит `data/imafia.json`, и Cloudflare сам пересобирает сайт. Запустить вручную: вкладка Actions → workflow → Run workflow. С галочкой «Только проверить» он ничего не коммитит, а только показывает, что нашёл.

**Видео без ручного запуска.** YouTube не пускает серверы GitHub, поэтому видео разбирает Mac: планировщик macOS (`~/Library/LaunchAgents/com.iuriev.mafia-stats-videos.plist`) в 01:30 и 10:00 запускает `scripts/videos/nightly.sh`: тот сначала запускает workflow обновления imafia и ждёт его (расписание GitHub опаздывает на часы, а нарезке видео нужны игры вечера), затем — `claude -p "/update-videos"` на Sonnet (и разметка речей тоже: `SPEECH_CLI_MODEL=sonnet`), который сам коммитит и пушит. Логи — `~/Library/Logs/mafia-stats/`, при ошибке приходит уведомление. Если Mac спал, запуск произойдёт при пробуждении; если был выключен — при включении (`RunAtLoad`). Отключить: `launchctl bootout gui/$(id -u)/com.iuriev.mafia-stats-videos`.

**Разбор игр по видео.** Раздел «Видео с играми» (публичный, база — `dist/videos.json`, собирает `scripts/build-videos.mjs`) показывает речи игроков, а кнопка «Разбор игры» открывает страницу с ходом игры (выставления, голоса, уходы, ночи, вскрытия) и оценкой каждого игрока по его настоящей роли. Речи размечает ноутбук (`scripts/videos/speeches.mjs`): YouTube не отдаёт субтитры серверам GitHub. После разметки игра кладётся в очередь `data/analysis-queue/` с расшифровкой. При push очереди workflow «Разбор игр по видео» делает разбор через Claude API (секрет репозитория `ANTHROPIC_API_KEY`, до 20 игр за запуск), пишет `data/analysis.json` и убирает игру из очереди. Расшифровка каждой разобранной игры навсегда сохраняется в `data/transcripts/<игра>.txt.gz` — по ней можно переразобрать игру без YouTube. Для уже разобранных игр из кэша ноутбука: `node scripts/videos/analysis.mjs --save-transcripts`. Разобрать локально по подписке, без API: `node scripts/videos/analysis.mjs` (очередь тогда тоже чистится). Игры без звука в видео (пустая расшифровка, сейчас club-22 и club-24) помечаются в `data/speeches.json` как `nosound` и больше не размечаются; заново — `speeches.mjs --force`. Трансляции, которые ещё идут (длительность 0), не записываются и подхватываются при следующем запуске.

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
npm run dev                      # http://localhost:8788
npm run deploy                   # собрать и задеплоить вручную (нужен npx wrangler login)
```

- `npm run check` — сборка, синтаксис страницы (для посетителя и для владельца) и проверка украинского перевода.
- `npm run smoke` — проверить запущенный сайт: вход, закрытость приватной части, данные (`node scripts/smoke.mjs <адрес>` — любой адрес, например прод).
- `npm run data:check` — проверить, что нового на imafia, ничего не записывая.
- `npm run data:update` — скачать новые игры в `data/imafia.json`.

## Работа с Claude Code и Cursor

- `CLAUDE.md` — правила проекта для Claude Code; `AGENTS.md` — то же для Cursor.
- `.claude/settings.json` — разрешённые команды проверки; запрещены ручной деплой и чтение `.dev.vars`.
- Команды: `/check` — полная проверка перед сдачей, `/update-data` — скачать новые игры, `/add-text` — новый текст на двух языках.

## Дальше (этап 2)

Переписать интерфейс на Vite + React + TypeScript:
- i18next с файлами `ru.json` / `uk.json` и правильными окончаниями;
- графики компонентами;
- тесты расчётов на Vitest и скриншот-тесты на Playwright.

Серверная часть и данные останутся как есть.
