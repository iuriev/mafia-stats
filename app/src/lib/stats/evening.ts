// «Игры за вечер»: процент побед игрока по номеру его игры за вечер и после победы/поражения в тот же вечер,
// против ожидания по его же ролям (p роли = его процент побед на этой роли по всей выборке).
import type { MyGame, Role } from '../types';

export type EvKey = '1' | '2' | '3' | '4+' | 'afterW' | 'afterL';
export const EV_KEYS: EvKey[] = ['1', '2', '3', '4+', 'afterW', 'afterL'];

export interface EvRow {
  k: EvKey;
  /** Игр в группе. */
  n: number;
  /** Побед. */
  w: number;
  /** Ожидаемо побед по ролям. */
  e: number;
  /** Отклонение в стандартных отклонениях. */
  z: number;
  /** |z| ≥ 2 и n ≥ 10. */
  notable: boolean;
}

export const Z_MIN = 2;
export const N_MIN = 10;

export function eveningStats(M: MyGame[]): EvRow[] {
  const rw: Record<number, [number, number]> = {};
  for (const g of M) {
    const r = (rw[g.role] ??= [0, 0]);
    r[0] += +g.won;
    r[1]++;
  }
  const p = (r: Role) => rw[r]![0] / rw[r]![1];

  const acc = Object.fromEntries(EV_KEYS.map((k) => [k, { n: 0, w: 0, e: 0, v: 0 }])) as Record<EvKey, { n: number; w: number; e: number; v: number }>;
  const add = (k: EvKey, g: MyGame) => {
    const a = acc[k];
    const q = p(g.role);
    a.n++;
    a.w += +g.won;
    a.e += q;
    a.v += q * (1 - q);
  };

  const ev = new Map<string, { g: MyGame; i: number }[]>();
  M.forEach((g, i) => {
    const k = g.src + g.date;
    let l = ev.get(k);
    if (!l) ev.set(k, (l = []));
    l.push({ g, i });
  });
  for (const l of ev.values()) {
    l.sort((a, b) => parseFloat(a.g.no) - parseFloat(b.g.no) || a.i - b.i);
    l.forEach(({ g }, j) => {
      add(j >= 3 ? '4+' : (String(j + 1) as EvKey), g);
      if (j > 0) add(l[j - 1]!.g.won ? 'afterW' : 'afterL', g);
    });
  }

  return EV_KEYS.map((k) => {
    const { n, w, e, v } = acc[k];
    const z = v > 0 ? (w - e) / Math.sqrt(v) : 0;
    return { k, n, w, e, z, notable: Math.abs(z) >= Z_MIN && n >= N_MIN };
  });
}
