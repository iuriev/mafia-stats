# Mafia Stats

Статистика клубной спортивной мафии Cappuccino Mafia Club: игры с [imafia.org](https://imafia.org/club/106) и архив [fiim.world](https://fiim.world/clubs/396). Обзор игрока, первая ночь, соперники и партнёры, рассадка, визуализации, рейтинг клуба. На русском и украинском.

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
functions/             серверные функции Cloudflare Pages: вход, приватный код, прокси к Claude
.github/workflows/     ежедневное обновление данных и проверка сборки
```

**Вход владельца.** Пароль хранится в секрете `OWNER_PASSWORD` на Cloudflare. После входа браузер получает подписанную cookie на 90 дней. Функция `functions/_middleware.js` вставляет приватный код в страницу только при этой cookie. Остальные получают страницу без приватных разделов, а `/private/*` для них отвечает 404. Смена пароля сразу завершает все старые сессии.

> Репозиторий публичный, поэтому исходники приватных разделов видны на GitHub. Защищено то, что на сайте: приватные разделы, запросы к Claude (а значит, твои токены) и изменение связей ников. Сами данные и так публичные — с imafia.org и fiim.world.

**Обновление данных.** Workflow «Обновление данных с imafia» каждый день в 03:17 UTC скачивает страницы клуба. Если появились новые игры, он коммитит `data/imafia.json`, и Cloudflare сам пересобирает сайт. Запустить вручную: вкладка Actions → workflow → Run workflow. С галочкой «Только проверить» он ничего не коммитит, а только показывает, что нашёл.

## Настройка Cloudflare Pages (один раз)

1. Панель Cloudflare → слева **Compute** → **Workers & Pages** → **Create application**. Переключись на вкладку **Pages** (или нажми ссылку «Get started» рядом с «Looking to deploy Pages?») → **Import an existing Git repository** → выбери `iuriev/mafia-stats`.
2. Настройки сборки:
   - Framework preset: **None**
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variables → добавь `NODE_VERSION` = `22`
3. **Save and Deploy.** Сайт появится по адресу вида `mafia-stats.pages.dev`.
4. Проект → **Settings → Variables and Secrets** → добавь (тип **Secret**, окружение **Production**):
   - `OWNER_PASSWORD` — пароль для входа;
   - `ANTHROPIC_API_KEY` — ключ с [console.anthropic.com](https://console.anthropic.com/settings/keys), нужен только для «Спросить»;
   - (необязательно) `ANTHROPIC_MODEL` — модель, по умолчанию `claude-sonnet-5-5`.

   После добавления секретов пересобери сайт: **Deployments** → последний деплой → **Retry deployment**.
5. (Необязательно) Хранилище правок ников, чтобы правки из вкладки «Ники» сохранялись на сервере, а не только в браузере:
   - **Storage & databases → Workers KV → Create namespace** `mafia-stats-nickmap`;
   - проект → **Settings → Bindings → Add → KV namespace**: имя переменной `NICKMAP`, пространство `mafia-stats-nickmap`.

## Локальный запуск

```bash
npm install
cp .dev.vars.example .dev.vars   # впиши пароль (и ключ Anthropic, если нужен «Спросить»)
npm run dev                      # http://localhost:8788
```

- `npm run data:check` — проверить, что нового на imafia, ничего не записывая.
- `npm run data:update` — скачать новые игры в `data/imafia.json`.

## Дальше (этап 2)

Переписать интерфейс на Vite + React + TypeScript:
- i18next с файлами `ru.json` / `uk.json` и правильными окончаниями;
- графики компонентами;
- тесты расчётов на Vitest и скриншот-тесты на Playwright.

Серверная часть и данные останутся как есть.
