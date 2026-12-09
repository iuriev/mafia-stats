// Сравнение двух игроков (перенос cmpAll/cmpStat/cmpPair/cmpSig/cmpMean/cmpPick/cmpMates из site/index.html).
// Считается по всем играм без фильтра периода, но с фильтром источников (дубли fiim и игры emotion без наших
// игроков не считаются); кэш — на версию правок ников и источники.
import { avg, team } from '../format';
import { emoOnlyGuests, isGuest, makeKey } from '../players';
import { srcPass, srcSet } from '../select';
import type { NickCtx, PlayerKey, Role, Seat, SrcFilter, Win } from '../types';

export interface CmpGame {
  date: string;
  win: Win;
  seats: Seat[];
}

const all = new WeakMap<NickCtx, Map<SrcFilter, CmpGame[]>>();
/** Все игры выбранных источников без фильтра периода, по возрастанию даты; кэш на контекст ников и источники. */
export function cmpAll(c: NickCtx, src: SrcFilter = 'all'): CmpGame[] {
  let bySrc = all.get(c);
  if (!bySrc) all.set(c, (bySrc = new Map()));
  const hit = bySrc.get(src);
  if (hit) return hit;
  const KEY = makeKey(c);
  const set = srcSet(src);
  const A: CmpGame[] = c.D.G.filter((g) => srcPass(set, g) && !emoOnlyGuests(g, KEY)).map((g) => ({
    date: g[4],
    win: g[5],
    seats: g[6].map((s) => ({ k: KEY(s[0]), r: s[1], pts: s[2], ex: s[3] || 0, fk: s[4], bm: s[5] })),
  }));
  A.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  bySrc.set(src, A);
  return A;
}

export interface NW {
  n: number;
  w: number;
}
export interface SlotStat extends NW {
  /** Игр за город на этом слоте и сколько из них убит первым. */
  rn: number;
  fk: number;
}
export interface CmpStat {
  k: PlayerKey;
  n: number;
  w: number;
  /** Баллы (только где они числом — imafia). */
  pts: number[];
  ex: number[];
  /** Игр за город и сколько раз убит первым. */
  rn: number;
  fk: number;
  /** Победы по порядку игр (1/0). */
  seq: number[];
  role: Record<Role, NW>;
  slot: SlotStat[];
  last20: NW;
}

/** Статистика игрока по всем играм. */
export function cmpStat(c: NickCtx, k: PlayerKey, src: SrcFilter = 'all'): CmpStat {
  // biome-ignore lint/correctness/noComponentHookFactories: R — не компонент, а заготовка счётчика {n, w}
  const R = (): NW => ({ n: 0, w: 0 });
  const o: CmpStat = {
    k,
    n: 0,
    w: 0,
    pts: [],
    ex: [],
    rn: 0,
    fk: 0,
    seq: [],
    role: { 1: R(), 2: R(), 3: R(), 4: R() },
    slot: Array.from({ length: 10 }, () => ({ n: 0, w: 0, rn: 0, fk: 0 })),
    last20: { n: 0, w: 0 },
  };
  for (const g of cmpAll(c, src)) {
    const i = g.seats.findIndex((s) => s.k === k);
    if (i < 0) continue;
    const s = g.seats[i]!;
    const won = team(s.r) === g.win ? 1 : 0;
    o.n++;
    o.w += won;
    o.seq.push(won);
    if (typeof s.pts === 'number') o.pts.push(s.pts);
    o.ex.push(+s.ex || 0);
    const rr = o.role[s.r];
    if (rr) {
      rr.n++;
      rr.w += won;
    }
    const sl = o.slot[i];
    if (sl) {
      sl.n++;
      sl.w += won;
    }
    if (s.r < 3) {
      o.rn++;
      o.fk += s.fk ? 1 : 0;
      if (sl) {
        sl.rn++;
        sl.fk += s.fk ? 1 : 0;
      }
    }
  }
  const l = o.seq.slice(-20);
  o.last20 = { n: l.length, w: l.reduce((x, y) => x + y, 0) };
  return o;
}

export interface CmpPair {
  /** Игр за одним столом. */
  n: number;
  same: NW;
  /** Против друг друга: победы a и b. */
  opp: { n: number; aw: number; bw: number };
  /** a доном начинал отстрел с b (и наоборот). */
  donA: number;
  donB: number;
}

/** Пара: игры за одним столом, в одной команде, друг против друга. */
export function cmpPair(c: NickCtx, a: PlayerKey, b: PlayerKey, src: SrcFilter = 'all'): CmpPair {
  const o: CmpPair = { n: 0, same: { n: 0, w: 0 }, opp: { n: 0, aw: 0, bw: 0 }, donA: 0, donB: 0 };
  for (const g of cmpAll(c, src)) {
    const sa = g.seats.find((s) => s.k === a),
      sb = g.seats.find((s) => s.k === b);
    if (!sa || !sb) continue;
    o.n++;
    const wa = team(sa.r) === g.win,
      wb = team(sb.r) === g.win;
    if (team(sa.r) === team(sb.r)) {
      o.same.n++;
      o.same.w += wa ? 1 : 0;
    } else {
      o.opp.n++;
      o.opp.aw += wa ? 1 : 0;
      o.opp.bw += wb ? 1 : 0;
    }
    if (sa.r === 4 && sb.r < 3 && sb.fk) o.donA++;
    if (sb.r === 4 && sa.r < 3 && sa.fk) o.donB++;
  }
  return o;
}

/** Заметна ли разница долей x1/n1 и x2/n2: 1 — больше у первого, −1 — у второго, 0 — нет (|z|<2 или меньше 10 игр). */
export function cmpSig(x1: number, n1: number, x2: number, n2: number): -1 | 0 | 1 {
  if (n1 < 10 || n2 < 10) return 0;
  const p = (x1 + x2) / (n1 + n2),
    se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (!se) return 0;
  const z = (x1 / n1 - x2 / n2) / se;
  return z >= 2 ? 1 : z <= -2 ? -1 : 0;
}

/** То же для средних (t Уэлча). */
export function cmpMean(a: number[], b: number[]): -1 | 0 | 1 {
  if (a.length < 10 || b.length < 10) return 0;
  const v = (x: number[]) => {
    const mm = avg(x);
    return x.reduce((s, y) => s + (y - mm) ** 2, 0) / (x.length - 1);
  };
  const se = Math.sqrt(v(a) / a.length + v(b) / b.length);
  if (!se) return 0;
  const t = (avg(a) - avg(b)) / se;
  return t >= 2 ? 1 : t <= -2 ? -1 : 0;
}

/** Роль в строках «Лучшая карта» (русский — ключ перевода). */
export const CMP_ROLE: Record<Role, string> = { 1: 'мирный', 2: 'шериф', 3: 'мафия', 4: 'дон' };

/** [роль или слот (1–10), доля]. */
export type Pick2 = [number, number];
export interface CmpPick {
  /** Лучшая/худшая роль (от 10 игр); худшая — только если ролей с 10+ играми больше одной. */
  bestR: Pick2 | undefined;
  worstR: Pick2 | null;
  /** Лучший/худший слот (от 8 игр). */
  bestS: Pick2 | undefined;
  worstS: Pick2 | null;
  /** Слот, где чаще всего убивают первым (от 8 игр за город). */
  fkS: Pick2 | undefined;
}

export function cmpPick(o: CmpStat): CmpPick {
  const rs = ([1, 2, 3, 4] as Role[])
    .filter((r) => o.role[r].n >= 10)
    .map((r): Pick2 => [r, o.role[r].w / o.role[r].n])
    .sort((x, y) => y[1] - x[1]);
  const sl = o.slot.map((s, i) => [i + 1, s] as const);
  const ss = sl
    .filter(([, s]) => s.n >= 8)
    .map(([i, s]): Pick2 => [i, s.w / s.n])
    .sort((x, y) => y[1] - x[1]);
  const fs = sl
    .filter(([, s]) => s.rn >= 8)
    .map(([i, s]): Pick2 => [i, s.fk / s.rn])
    .sort((x, y) => y[1] - x[1]);
  return { bestR: rs[0], worstR: rs.length > 1 ? rs.at(-1)! : null, bestS: ss[0], worstS: ss.length > 1 ? ss.at(-1)! : null, fkS: fs[0] };
}

/** Частые соседи по столу: [ключ, игр вместе], не больше lim (гости emotion не считаются). */
export function cmpMates(c: NickCtx, k: PlayerKey, lim: number, src: SrcFilter = 'all'): [PlayerKey, number][] {
  const m = new Map<PlayerKey, number>();
  for (const g of cmpAll(c, src)) {
    if (!g.seats.some((s) => s.k === k)) continue;
    for (const s of g.seats) if (s.k !== k && !isGuest(s.k)) m.set(s.k, (m.get(s.k) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, lim);
}
