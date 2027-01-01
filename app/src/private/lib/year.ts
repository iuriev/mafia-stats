// «Как прошёл год»: расчёт итогов года одного игрока (без React). Источники — по фильтру, период — сам год.
import { makeKey, isGuest } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { allStats, chrono, type RecVal } from '../../lib/stats/records';
import { dupPairs, playerVideos, slotSpeeches, type VideoDetail, type VideoList } from '../../lib/stats/videos';
import { cmpSig } from '../../lib/stats/compare';
import type { MyGame, NickCtx, PlayerKey, Role, SrcFilter } from '../../lib/types';

/** Отмечаем каждую сотую игру. */
export const NTH = 100;
/** Лучший и трудный месяц выбираем среди месяцев от стольких игр. */
export const MONTH_MIN = 5;
/** «Игровой день» показываем от стольких игр за год. */
export const DAY_MIN = 20;

export interface YearCell {
  id: string;
  date: string;
  role: Role;
  /** 1 победа, -1 поражение, 0 ничья. */
  res: 1 | 0 | -1;
  /** Какая это по счёту игра за всё время, если она юбилейная. */
  nth: number | null;
}
export interface YearMonth {
  /** 0–11. */
  m: number;
  n: number;
  w: number;
  evenings: YearCell[][];
  mark: 'best' | 'worst' | null;
}
export interface YearDay {
  /** День недели, 0 — понедельник. */
  d: number;
  n: number;
  of: number;
}
export interface YearRole {
  r: Role;
  n: number;
  w: number;
  pn: number;
  pw: number;
  /** Заметна ли разница с прошлым годом. */
  sig: -1 | 0 | 1;
}
export interface YearPerson {
  k: PlayerKey;
  n: number;
}
export interface YearStats {
  year: string;
  n: number;
  w: number;
  evenings: number;
  people: number;
  prev: { n: number; w: number } | null;
  months: YearMonth[];
  day: YearDay | null;
  prevDay: YearDay | null;
  winStreak: RecVal | null;
  perfect: RecVal | null;
  weekStreak: RecVal | null;
  loseStreak: RecVal | null;
  roles: YearRole[];
  /** С кем больше всего общих игр. */
  top: YearPerson | null;
  /** Новые лица по убыванию общих игр; null — до этого года игр нет, сравнивать не с чем. */
  fresh: YearPerson[] | null;
}

const gamesOf = (c: NickCtx, src: SrcFilter, per: string, me: PlayerKey) => selectGames(c.D, makeKey(c), { src, per }, me);
const wins = (M: MyGame[]) => M.filter((g) => g.won).length;
const evKey = (g: MyGame) => g.src + g.date;

/** Годы, в которые игрок играл, по возрастанию. */
export function yearsOf(c: NickCtx, src: SrcFilter, me: PlayerKey): string[] {
  return [...new Set(gamesOf(c, src, 'all', me).M.map((g) => g.date.slice(0, 4)))].sort();
}

/** Год по умолчанию: последний завершённый к дате today, а если такого нет — последний. */
export function defaultYear(years: string[], today: string): string | null {
  return years.filter((y) => y < today.slice(0, 4)).at(-1) ?? years.at(-1) ?? null;
}

/** День недели, на который пришлось не меньше половины игр. */
function mainDay(M: MyGame[]): YearDay | null {
  if (M.length < DAY_MIN) return null;
  const by = new Array<number>(7).fill(0);
  for (const g of M) by[(new Date(g.date + 'T00:00:00Z').getUTCDay() + 6) % 7]!++;
  const n = Math.max(...by);
  return n * 2 >= M.length ? { d: by.indexOf(n), n, of: M.length } : null;
}

/** Самая длинная серия поражений (ничья серию обрывает). */
function losing(M: MyGame[]): RecVal | null {
  let best: RecVal | null = null;
  let run = 0;
  let from: MyGame | null = null;
  for (const g of M) {
    if (g.won || g.win === 0) {
      run = 0;
      continue;
    }
    if (!run++) from = g;
    if (!best || run > best.v) best = { v: run, id: g.id, date: g.date, from: { id: from!.id, date: from!.date } };
  }
  return best;
}

function markMonths(months: YearMonth[]): void {
  const L = months.filter((m) => m.n >= MONTH_MIN).sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n);
  const best = L[0];
  const worst = L.at(-1);
  if (!best || !worst || best.w / best.n === worst.w / worst.n) return;
  best.mark = 'best';
  worst.mark = 'worst';
}

/** С кем играл: игрок → общих игр (без самого игрока). */
function tablemates(M: MyGame[]): Map<PlayerKey, number> {
  const m = new Map<PlayerKey, number>();
  for (const g of M) g.seats.forEach((s, i) => i !== g.mi && m.set(s.k, (m.get(s.k) ?? 0) + 1));
  return m;
}

/** Итоги года; null — в этом году игр не было. */
export function yearStats(c: NickCtx, src: SrcFilter, me: PlayerKey, year: string): YearStats | null {
  const sel = gamesOf(c, src, year, me);
  const M = chrono(sel.M) as MyGame[];
  if (!M.length) return null;
  const all = chrono(gamesOf(c, src, 'all', me).M) as MyGame[];
  const before = all.filter((g) => g.date < year);
  const P = before.filter((g) => g.date.startsWith(String(+year - 1)));

  const months: YearMonth[] = [];
  let ev = '';
  M.forEach((g, i) => {
    const m = +g.date.slice(5, 7) - 1;
    let cur = months.at(-1);
    if (!cur || cur.m !== m) months.push((cur = { m, n: 0, w: 0, evenings: [], mark: null }));
    if (evKey(g) !== ev) cur.evenings.push([]);
    ev = evKey(g);
    const no = before.length + i + 1;
    cur.evenings.at(-1)!.push({ id: g.id, date: g.date, role: g.role, res: g.won ? 1 : g.win === 0 ? 0 : -1, nth: no % NTH ? null : no });
    cur.n++;
    cur.w += +g.won;
  });
  markMonths(months);

  const mates = tablemates(M);
  const list = [...mates].filter(([k]) => !isGuest(k)).map(([k, n]): YearPerson => ({ k, n }));
  list.sort((a, b) => b.n - a.n);
  const known = tablemates(before);
  const day = mainDay(M);
  const prevDay = mainDay(P);
  const recs = allStats(sel.A).get(me)?.recs;

  return {
    year,
    n: M.length,
    w: wins(M),
    evenings: new Set(M.map(evKey)).size,
    people: mates.size,
    prev: P.length ? { n: P.length, w: wins(P) } : null,
    months,
    day,
    prevDay: day && prevDay && prevDay.d !== day.d ? prevDay : null,
    winStreak: recs?.winStreak ?? null,
    perfect: recs?.perfect ?? null,
    weekStreak: recs?.weekStreak ?? null,
    loseStreak: losing(M),
    roles: ([1, 2, 3, 4] as Role[]).map((r) => {
      const a = M.filter((g) => g.role === r);
      const b = P.filter((g) => g.role === r);
      const [w, pw] = [wins(a), wins(b)];
      return { r, n: a.length, w, pn: b.length, pw, sig: cmpSig(w, a.length, pw, b.length) };
    }),
    top: list[0] ?? null,
    fresh: before.length ? list.filter((p) => !known.has(p.k)) : null,
  };
}

export interface YearAir {
  /** Игр на видео. */
  n: number;
  /** Секунд записи. */
  sec: number;
  /** Секунд речей игрока. */
  talk: number;
}

/** Игры года на видео: длительность записи и время речей игрока (речи — из загруженных подробностей игр). */
export function yearAir(c: NickCtx, src: SrcFilter, me: PlayerKey, year: string, db: Pick<VideoList, 'G'>, det: Record<string, unknown>): YearAir | null {
  const L = playerVideos(gamesOf(c, src, year, me).M, db, dupPairs(c.D));
  if (!L.length) return null;
  let sec = 0;
  let talk = 0;
  for (const { g, v, vid } of L) {
    sec += Math.max(0, v[2] - v[1]);
    const d = det[vid];
    if (!Array.isArray(d)) continue;
    for (const [, a, b] of slotSpeeches(d as VideoDetail, g.mi + 1)) if (typeof b === 'number' && b > a) talk += b - a;
  }
  return { n: L.length, sec, talk };
}
