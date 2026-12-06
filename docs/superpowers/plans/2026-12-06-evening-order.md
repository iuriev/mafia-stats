# «Игры за вечер» — план

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Блок «Игры за вечер» в «Обзоре»: процент побед игрока по номеру его игры за вечер и после победы/поражения, против ожидания по его ролям.

**Architecture:** Чистая функция `eveningStats(M)` в `app/src/lib/stats/evening.ts` поверх выборки `useSel().M` (ключи игроков с правками ников уже учтены в `selectGames`). Компонент `EveningOrder.tsx` в `views/overview/`, вставляется в `View.tsx` после панели «Процент побед по ходу игр».

**Tech Stack:** React + TS, i18next (ключ — русская фраза, `views/overview/uk.json`), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-06-evening-order-design.md`

## Global Constraints
- Вечер = `src + date`; порядок по `parseFloat(no)`, при равенстве — порядок в выборке.
- Группы: `'1' | '2' | '3' | '4+' | 'afterW' | 'afterL'`; первая игра вечера в afterW/afterL не входит.
- Ожидание: p(роль) = победы/игры игрока на этой роли по всей M; e = Σp, v = Σp(1−p), z = (w − e)/√v (v = 0 → z = 0).
- «Заметно»: |z| ≥ 2 и n ≥ 10.
- Все новые фразы — ключи t() с переводом в `views/overview/uk.json`; украинский без ы/э/ё/ъ.
- 360 px без горизонтальной прокрутки.

## Review Focus
- Игрок с одной игрой за вечер везде → только группа «1», afterW/afterL пустые: строки с n = 0 не рисуются.
- Игрок только с fiim (ключ `f:…`) — блок работает так же (тест рендера на fiim-игрока уже есть в View.test).
- Роль со 100%/0% побед → v = 0, без NaN/Infinity.
- Номера вида «1.1», «10» после «9» — сортировка числовая, не строковая.
- Узкий фильтр периода (мало игр) → блок есть, вывод «Заметной разницы нет».

---

### Task 1: расчёт `eveningStats`

**Files:** Create `app/src/lib/stats/evening.ts`, Test `app/src/lib/stats/evening.test.ts`

**Interfaces — Produces:**
```ts
export type EvKey = '1' | '2' | '3' | '4+' | 'afterW' | 'afterL';
export interface EvRow { k: EvKey; n: number; w: number; e: number; z: number; notable: boolean }
export function eveningStats(M: MyGame[]): EvRow[]   // всегда 6 строк в порядке EvKey
```

- [ ] Тесты: (1) синтетика — два вечера с номерами «9»,«10»,«1.1»: порядок числовой, суммы n по 1/2/3/4+ = M.length,
  n(afterW)+n(afterL) = M.length − число вечеров; (2) роль со 100% побед → z конечен; (3) notable только при |z|≥2 и n≥10;
  (4) фикстура: игрок 5686 при src=all, per=all — те же инварианты сумм на реальной выборке.
- [ ] Реализация, тесты зелёные.

### Task 2: блок в «Обзоре»

**Files:** Create `app/src/views/overview/EveningOrder.tsx`; Modify `View.tsx` (после панели «Процент побед по ходу игр»), `uk.json`, `View.test.tsx`; стили — в общий `styles/ui.css` не лезть, классы блока локально (inline-стили на переменных темы или маленький `EveningOrder.module.css`, если CSS Modules уже приняты в разделе).

- [ ] Панель `Panel title="Игры за вечер" className="full"`: строки «1-я игра», «2-я игра», «3-я игра», «4-я и дальше», «после победы», «после поражения»
  (n = 0 — строку не рисовать); полоса процента побед, отметка ожидания, справа «{{w}} из {{n}}».
  Подпись «Отметка — ожидаемо по ролям игрока». Вывод: для каждой заметной строки
  «{{what}}: заметно сильнее/слабее — {{pct}} при ожидаемых {{exp}}», иначе «Заметной разницы нет».
- [ ] Тест рендера: у 5686 на фикстуре панель есть, строк 6, «Укр» переводит заголовок.
- [ ] `npm run check` зелёный; `npm run dev` + `npm run smoke`; браузер 1280 и 390, «Укр».
- [ ] Коммит в `react` только после фазы переезда / по просьбе Ивана (см. память «коммит после каждой фазы»).
