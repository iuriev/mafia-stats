// «Первая ночь»: кого убивают первым, когда я дон/в мафии, и кто из донов начинал с меня
// (расчёт из firstNight() в site/index.html).
import { isGuest } from '../players';
import type { MyGame, PlayerKey } from '../types';

/** Режим: только игры доном или все игры за мафию (S.fn). */
export type FnMode = 'don' | 'blk' | (string & {});

export interface DonVsMe {
  /** Игр за город, где этот игрок был доном. */
  n: number;
  /** Из них меня убили первым. */
  k: number;
}

export interface FirstNight {
  /** Мои игры доном (или за мафию). */
  mine: MyGame[];
  /** Кого убивали первым в этих играх: [игрок, раз] по убыванию. */
  vs: [PlayerKey, number][];
  /** Сколько раз первым убит шериф. */
  sher: number;
  /** Игр без отстрела первой ночью. */
  none: number;
  /** Мои игры за город, где меня убили первым. */
  killed: MyGame[];
  /** Мои игры за город. */
  red: MyGame[];
  /** Доны в играх, где меня убили первым: [дон, раз] по убыванию. */
  dks: [PlayerKey, number][];
  /** Доны против меня (от двух игр): [дон, {n, k}] — сначала больше убийств, потом доля. */
  dvr: [PlayerKey, DonVsMe][];
  /** Игры, где меня убили первым и есть лучший ход. */
  bms: MyGame[];
}

export function firstNight(M: MyGame[], fn: FnMode): FirstNight {
  const mine = M.filter((g) => (fn === 'don' ? g.role === 4 : g.role >= 3));
  const cnt = new Map<PlayerKey, number>();
  let sher = 0,
    none = 0;
  for (const g of mine) {
    const v = g.seats.find((s) => s.fk);
    if (!v) {
      none++;
      continue;
    }
    cnt.set(v.k, (cnt.get(v.k) || 0) + 1);
    if (v.r === 2) sher++;
  }
  const vs = [...cnt].filter(([k]) => !isGuest(k)).sort((a, b) => b[1] - a[1]);
  const killed = M.filter((g) => g.fk && g.role < 3);
  const dk = new Map<PlayerKey, number>();
  for (const g of killed) {
    const d = g.seats.find((s) => s.r === 4);
    if (d) dk.set(d.k, (dk.get(d.k) || 0) + 1);
  }
  const red = M.filter((g) => g.role < 3);
  const dv = new Map<PlayerKey, DonVsMe>();
  for (const g of red) {
    const d = g.seats.find((s) => s.r === 4);
    if (!d) continue;
    const o = dv.get(d.k) || { n: 0, k: 0 };
    o.n++;
    if (g.fk) o.k++;
    dv.set(d.k, o);
  }
  const dvr = [...dv].filter(([k, o]) => o.n >= 2 && !isGuest(k)).sort((a, b) => b[1].k - a[1].k || b[1].k / b[1].n - a[1].k / a[1].n);
  const bms = killed.filter((g) => g.bm != null);
  const dks = [...dk].filter(([k]) => !isGuest(k)).sort((a, b) => b[1] - a[1]);
  return { mine, vs, sher, none, killed, red, dks, dvr, bms };
}
