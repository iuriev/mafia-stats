# Видео с играми — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** база речей игроков по видео канала клуба и приватный раздел «Видео с играми» со встроенным плеером.

**Architecture:** Node-скрипты в `scripts/videos/` (yt-dlp, ffmpeg, tesseract, `claude -p`/Claude API) пишут
`data/videos.json` (видео → игры с таймкодами) и `data/speeches.json` (игра → речи). Сборка кладёт их в
`dist/private/videos.json`, Worker отдаёт владельцу через `/api/videos`, UI — в `site/private.js`.

**Tech Stack:** Node 22 (ESM, `node:test`), yt-dlp, ffmpeg, tesseract (eng+ukr+rus), Claude (CLI локально, API в CI).

**Spec:** `docs/superpowers/specs/2026-12-03-video-speeches-design.md`

## Global Constraints

- Коммит и push — только по просьбе Ивана; вместо шагов «Commit» — показать изменения.
- Приватный UI только в `site/private.js`; из `index.html` — только через `typeof X`.
- Каждая новая русская фраза интерфейса — с украинским переводом в `UKD`; `npm run check` без ошибок.
- Ники игроков не переводятся и не правятся.
- `data/imafia.json`, `data/fiim.json` не менять.
- Сырьё (субтитры, кадры) — только в `.cache/videos/` (добавить в `.gitignore`).
- Мобильная версия: всё видно на 360–400 px без горизонтальной прокрутки.
- Термины: «слот», «место», «город», «мафия».

## Review Focus

- Видео с двумя столами в один вечер (Стіл 1 / Стіл 2) — игры не должны перепутаться между видео.
- Видео, разбитое на несколько частей (одна дата — 2–3 ролика), и обрезанные/пустые трансляции (длина < 10 мин).
- Видео без субтитров или с запретом встраивания — помечаются, раздел даёт ссылку на YouTube вместо плеера.
- Игра, где выбранный игрок не сказал ни одной речи (убит в первую ночь) — игра показывается с пометкой.
- Повторный запуск не трогает готовое и не теряет ручных исправлений (`data/videos.json` правится руками при ошибке сопоставления).

---

### Task 1: Список видео и дата из названия

**Files:** Create `scripts/videos/lib.mjs`, `scripts/videos/list.mjs`, `scripts/videos/lib.test.mjs`; Modify `.gitignore`.

**Interfaces — Produces:**
- `parseTitleDate(title: string): string|null` — `'YYYY-MM-DD'`.
- `tableFromTitle(title): 1|2|null`.
- `list.mjs` пишет `.cache/videos/channel.json`: `[{id,title,dur,date,table}]`.

- [ ] Тест `parseTitleDate`: `'2.12..2026 Відкритий вечір Стіл 1'→'2026-12-02'`, `'03.12.25 Відкритий вечір …'→'2025-12-03'`,
  `'Фінал літа 20.09.26 …'→'2026-09-20'`, `'1.04.26 - Відкритий вечір'→'2026-04-01'`, `'Sorting Hat'→null`; `tableFromTitle('… Стіл 2')→2`.
- [ ] Реализация, `node --test scripts/videos/` — PASS.
- [ ] `list.mjs`: `yt-dlp --flat-playlist` по `@CappuccinoMafiaClub/streams`, ~366 записей; `.cache/` в `.gitignore`.

### Task 2: Сопоставление видео с играми

**Files:** Create `scripts/videos/frames.mjs`, `scripts/videos/match.mjs`, `scripts/videos/map.mjs`; Test `scripts/videos/lib.test.mjs`.

**Interfaces:**
- Consumes: `channel.json`, `data/*.json` (игры, ники, рассадка).
- Produces: `data/videos.json`: `{ updated, videos: { [id]: { title, date, dur, embed, games: [[gameId,start,end]], note? } } }`.
- `matchSegments(samples: {t, no?:number, nicks?:string[]}[], candidates: Game[]): [gameId,start,end][]` в `match.mjs`.

- [ ] Тест `matchSegments`: последовательность сэмплов с `no: 187…190` → четыре отрезка с id `club-187…190`;
  сэмплы с OCR-никами (с опечатками) → игра с наибольшим совпадением ников по слотам; незнакомые сэмплы → пропуск.
- [ ] `frames.mjs`: кадр каждые 30 с из потока (`yt-dlp -g` + `ffmpeg -ss`), OCR правого верха (номер игры) и
  нижней полосы (10 ников); результат кэшируется в `.cache/videos/<id>/ocr.json`.
- [ ] `map.mjs`: для каждого видео — кандидаты по дате (±1 день), `matchSegments`, `embed` из yt-dlp; видео без
  уверенного результата — `games: []` и `note`.
- [ ] Прогон по всему каналу, отчёт: сколько видео/игр сопоставлено, список непокрытых.

### Task 3: Разметка речей

**Files:** Create `scripts/videos/subs.mjs`, `scripts/videos/speeches.mjs`, `scripts/videos/prompt.md`; Test `lib.test.mjs`.

**Interfaces:**
- Produces: `data/speeches.json`: `{ [gameId]: [[slot,start,end,kind,summary], …] }`, kind ∈ `day|last|other`.
- `sliceSubs(lines: {t:number,text:string}[], start, end): string` (`[мм:сс] текст` построчно).
- `validateSpeeches(raw, gameStart, gameEnd): Speech[]` — отбрасывает слоты вне 1–10, время вне игры.

- [ ] Тесты `sliceSubs` и `validateSpeeches` (слот 11 и время за пределами игры отбрасываются).
- [ ] `subs.mjs`: авто-субтитры uk (кэш), устранение «бегущих» повторов (как в пробе 2.12.2026).
- [ ] `speeches.mjs`: на игру — промпт с рассадкой (слот → ник) и расшифровкой → JSON; движок `claude -p --model sonnet`
  локально или Claude API при `ANTHROPIC_API_KEY`; пропуск готовых игр; `--limit N`, `--video ID`.
- [ ] Проверка на видео CAJojeAIt5g: речи KHARKIV совпадают с ручной выжимкой (16 речей).

### Task 4: Раздел «Видео с играми»

**Files:** Modify `scripts/build-site.mjs`, `worker/index.js`, `site/private.js`, `site/index.html` (UKD); Create `functions/api/videos.js`.

- [ ] Сборка: `dist/private/videos.json` = `{videos, speeches}`; `/api/videos` (GET, только владелец, иначе 404).
- [ ] UI: вкладка «Видео с играми»; игры выбранного игрока (новые сверху): дата, номер, роль, итог; речи
  «таймкод — выжимка»; клик → модальное окно `youtube-nocookie.com/embed/<id>?start=N&autoplay=1`, без встраивания — ссылка.
- [ ] `npm run check`, `npm run dev` + `npm run smoke`, браузер: десктоп и 390 px, посетитель (раздела нет, `/api/videos` 404) и владелец, «Укр».

### Task 5: Ежедневный шаг

**Files:** Modify `.github/workflows/update-data.yml`; Create `scripts/videos/run.mjs`.

- [ ] `run.mjs --new`: list → map новых видео → speeches новых игр (лимит).
- [ ] Шаг в workflow после imafia (секрет `ANTHROPIC_API_KEY`); сначала ручной запуск-проверка, пускает ли YouTube GitHub.
