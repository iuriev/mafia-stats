# AGENTS.md

Инструкции для Cursor и других агентов. **Правила и устройство проекта — в `CLAUDE.md`, следуй ему
полностью.** Как развернуть и настроить — в `README.md`.

Коротко:
- интерфейс — `app/` (Vite + React + TypeScript): публичные разделы `app/src/views/<вкладка>/`,
  приватные (только для владельца) — `app/src/private/`, расчёты — `app/src/lib/`, состояние — zustand в `app/src/stores/`;
- новая русская фраза — сразу с украинским переводом в `uk.json` (ключ — русская фраза);
- сервер — `worker/index.js` + `functions/`;
- данные — `data/`, их меняют только скрипты;
- перед сдачей: `npm run check`, затем `npm run dev`, `npm run smoke` и `npm run e2e`;
- коммит и push — только по просьбе: push в `main` после зелёного `check.yml` деплоит прод.
