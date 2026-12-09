// «Рассадка»: статистика по слотам за столом (перенос seats() и seatRank() из site/index.html).
import type { MyGame, Role } from '../types';

export interface SeatRow {
  /** Номер места 1–10. */
  s: number;
  n: number;
  w: number;
  /** Убит первым. */
  k: number;
  /** Чёрная карта (мафия или дон). */
  b: number;
  /** Шериф. */
  sh: number;
}

export function seatRows(M: MyGame[]): SeatRow[] {
  return [...Array(10)].map((_, i) => {
    const a = M.filter((g) => g.mi === i);
    return {
      s: i + 1,
      n: a.length,
      w: a.filter((g) => g.won).length,
      k: a.filter((g) => g.fk).length,
      b: a.filter((g) => g.role >= 3).length,
      sh: a.filter((g) => g.role === 2).length,
    };
  });
}

/** Игры на месте s (1–10). */
export const atSeat = (M: MyGame[], s: number) => M.filter((g) => g.mi === s - 1);

/** Побед и игр в списке. */
export function wn(list: Pick<MyGame, 'won'>[]): { n: number; w: number } {
  return { n: list.length, w: list.filter((g) => g.won).length };
}

/** Порог: место меньше чем с BEST_MIN играми в «лучшие» не попадает. */
export const BEST_MIN = 5;
/** Индексы лучших по проценту побед: top мест (равные с последним — тоже), только с n ≥ BEST_MIN;
 *  если таких мест не больше top, подсвечивать нечего — пусто. */
export function bestIdx(rows: { n: number; w: number }[], top = 3): Set<number> {
  const ok = rows.map((r, i) => ({ i, p: r.w / r.n, n: r.n })).filter((r) => r.n >= BEST_MIN);
  if (ok.length <= top) return new Set();
  ok.sort((a, b) => b.p - a.p);
  const cut = ok[top - 1]!.p;
  return new Set(ok.filter((r) => r.p >= cut).map((r) => r.i));
}

/** Клетка тепловой карты «место × роль»: фон или null (меньше 3 игр — без заливки). */
export function heatBg(w: number, n: number): string | null {
  if (n < 3) return null;
  const p = w / n;
  return `color-mix(in srgb,${p >= 0.5 ? 'var(--ok)' : 'var(--red)'} ${Math.round(Math.abs(p - 0.5) * 2 * 45)}%,transparent)`;
}

export interface RankRow {
  s: number;
  n: number;
  w: number;
  p: number;
  d: number;
  z: number;
}
export interface SeatRank {
  AV: number;
  /** Места с играми, по порядку слотов. */
  R: RankRow[];
}

/** «На каком месте мне лучше играть»: отклонение процента побед на месте от среднего; null без игр. */
export function seatRank(M: MyGame[]): SeatRank | null {
  if (!M.length) return null;
  const AV = M.filter((g) => g.won).length / M.length;
  const R = [...Array(10)]
    .map((_, i) => {
      const a = M.filter((g) => g.mi === i);
      const n = a.length,
        w = a.filter((g) => g.won).length;
      const p = n ? w / n : 0;
      const se = n ? Math.sqrt((AV * (1 - AV)) / n) : 1;
      return { s: i + 1, n, w, p, d: p - AV, z: n ? (p - AV) / se : 0 };
    })
    .filter((r) => r.n);
  return { AV, R };
}

export type SeatTag = 'few' | 'good' | 'bad' | 'usual';
export const seatTag = (r: RankRow): SeatTag => (r.n < 10 ? 'few' : r.z >= 0.9 ? 'good' : r.z <= -0.9 ? 'bad' : 'usual');

/** Порядок для полос (лучшее → худшее), масштаб полосы, лучшие и худшие места. */
export function seatRankView(sr: SeatRank) {
  const sorted = [...sr.R].sort((a, b) => b.p - a.p);
  const span = Math.max(0.15, ...sr.R.map((r) => Math.abs(r.d)));
  const good = sorted.filter((r) => r.n >= 10 && r.z >= 0.9);
  const bad = [...sorted].reverse().filter((r) => r.n >= 10 && r.z <= -0.9);
  return { sorted, span, good, bad };
}

export const ROLES: Role[] = [1, 2, 3, 4];
