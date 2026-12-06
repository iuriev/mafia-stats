// «Обзор»: KPI, плитки ролей, по годам и источникам, вечер за вечером, накопительный процент побед
// (перенос overview() и drawCum() из site/index.html).
import { avg, pct } from '../format';
import type { MyGame, Role } from '../types';

export interface RoleTile {
  r: Role;
  n: number;
  w: number;
  ex: number;
  pct: string;
  exS: string;
}

export interface Overview {
  raw: { n: number; w: number; redN: number; redW: number; blkN: number; blkW: number; ex: number; fk: number };
  /** Подписи KPI: игр, % побед, % за город, % за мафию, доп за игру, раз убит первым. */
  text: [number, string, string, string, string, number];
  roles: RoleTile[];
  /** ['ГГГГ|i/f', [игр, побед]] — от новых к старым. */
  years: [string, [number, number]][];
  /** [дата, игры вечера] — от новых к старым. */
  evenings: [string, MyGame[]][];
}

export function overviewStats(M: MyGame[]): Overview | null {
  if (!M.length) return null;
  const w = M.filter((g) => g.won).length;
  const red = M.filter((g) => g.role < 3);
  const blk = M.filter((g) => g.role >= 3);
  const redW = red.filter((g) => g.won).length;
  const blkW = blk.filter((g) => g.won).length;
  const ex = avg(M.map((g) => g.ex));
  const fk = M.filter((g) => g.fk).length;
  const roles = ([1, 2, 3, 4] as Role[]).map((r) => {
    const a = M.filter((g) => g.role === r);
    const ww = a.filter((g) => g.won).length;
    const e = avg(a.map((g) => g.ex));
    return { r, n: a.length, w: ww, ex: e, pct: pct(ww, a.length), exS: e.toFixed(2) };
  });
  const yr: Record<string, [number, number]> = {};
  for (const g of M) {
    const k = g.date.slice(0, 4) + '|' + g.src;
    const o = (yr[k] ??= [0, 0]);
    o[0]++;
    o[1] += +g.won;
  }
  const years = Object.keys(yr)
    .sort()
    .reverse()
    .map((k) => [k, yr[k]!] as [string, [number, number]]);
  const byD: Record<string, MyGame[]> = {};
  for (const g of M) (byD[g.date] ??= []).push(g);
  const evenings = Object.keys(byD)
    .sort()
    .reverse()
    .map((d) => [d, byD[d]!] as [string, MyGame[]]);
  return {
    raw: { n: M.length, w, redN: red.length, redW, blkN: blk.length, blkW, ex, fk },
    text: [M.length, pct(w, M.length), pct(redW, red.length), pct(blkW, blk.length), ex.toFixed(2), fk],
    roles,
    years,
    evenings,
  };
}

/** Геометрия графика «Процент побед по ходу игр» (drawCum): накопительный процент после каждой игры. */
export interface CumChart {
  /** Линии сетки 0, 25, 50, 75, 100%. */
  grid: { v: number; y: number }[];
  /** Точки полилинии «x,y …» (toFixed(1)). */
  points: string;
  /** Многоугольник заливки. */
  area: string;
  last: { x: number; y: number; pct: number };
  l: number;
  r: number;
  H: number;
  W: number;
}

export function cumChart(M: Pick<MyGame, 'won'>[], W: number, H: number): CumChart | null {
  const l = 40,
    r = 12,
    t = 10,
    b = 26;
  if (!M.length || !W) return null;
  let w = 0;
  const pts = M.map((g, i) => {
    w += +g.won;
    return w / (i + 1);
  });
  const x = (i: number) => l + (M.length < 2 ? 0 : (i * (W - l - r)) / (M.length - 1));
  const y = (v: number) => t + (1 - v) * (H - t - b);
  const points = pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lastV = pts[pts.length - 1]!;
  return {
    grid: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, y: y(v) })),
    points,
    area: `${x(0)},${y(0)} ${points} ${x(pts.length - 1)},${y(0)}`,
    last: { x: x(pts.length - 1), y: y(lastV), pct: Math.round(lastV * 100) },
    l,
    r,
    H,
    W,
  };
}
