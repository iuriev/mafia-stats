// Раскладка графиков «Визуализаций» (перенос из site/index.html: netScatter, netBub, drawForm) —
// чистые функции: координаты, шкалы, подписи; разметку строят компоненты.
import type { MyGame, PlayerKey } from '../types';
import { rolling, type Partner } from './viz';

/** Квадрант карты: tr — выше среднего и вместе, и против; bl — ниже в обоих; tl/br — смешанные. */
export type Quad = 'tr' | 'tl' | 'br' | 'bl';
export const QC: Record<Quad, string> = { tr: 'hsl(140 55% 45%)', bl: 'hsl(355 65% 55%)', tl: 'var(--club)', br: 'hsl(40 80% 50%)' };

export interface ScatterPoint extends Partner {
  px: number;
  py: number;
  r: number;
  q: Quad;
}
export interface ScatterLayout {
  /** Узкий экран (< 560 px): меньше точки, подписи и отступы. */
  NAR: boolean;
  l: number;
  r: number;
  tp: number;
  b: number;
  W: number;
  H: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  x: (v: number) => number;
  y: (v: number) => number;
  /** Линии сетки по 10%. */
  xTicks: number[];
  yTicks: number[];
  /** Точки в порядке отрисовки (большие снизу). */
  pts: ScatterPoint[];
  /** Подписи, для которых нашлось место. */
  labels: { k: PlayerKey; x: number; y: number }[];
}

/** Шкала с запасом 4% вокруг данных, 50% и среднего, кратная 5%. */
function dom(a: number[], AV: number): [number, number] {
  let lo = Math.min(0.5, AV, ...a) - 0.04;
  let hi = Math.max(0.5, AV, ...a) + 0.04;
  lo = Math.max(0, Math.floor(lo * 20) / 20);
  hi = Math.min(1, Math.ceil(hi * 20) / 20);
  return [lo, hi];
}

/**
 * Карта «с ним и против»: до 60 соседей с ≥3 играми и вместе, и против, и ≥ vmin игр за столом.
 * AV — мой средний процент побед (доля); nameLen — длина ника для оценки ширины подписи. null — нет точек.
 */
export function scatterLayout(all: Partner[], AV: number, W: number, H: number, vmin: number, nameLen: (k: PlayerKey) => number): ScatterLayout | null {
  const NAR = W < 560;
  const l = NAR ? 62 : 60;
  const r = NAR ? 12 : 24;
  const tp = 34;
  const b = NAR ? 80 : 72;
  const L = all.filter((o) => o.sn >= 3 && o.on >= 3 && o.n >= vmin).slice(0, 60);
  if (!L.length) return null;
  const px = L.map((o) => o.sw / o.sn);
  const py = L.map((o) => o.ow / o.on);
  const [x0, x1] = dom(px, AV);
  const [y0, y1] = dom(py, AV);
  const mx = Math.max(...L.map((o) => o.n));
  const x = (v: number) => l + ((v - x0) / (x1 - x0)) * (W - l - r);
  const y = (v: number) => tp + (1 - (v - y0) / (y1 - y0)) * (H - tp - b);
  const qOf = (a: number, c: number): Quad => (a >= AV ? (c >= AV ? 'tr' : 'br') : c >= AV ? 'tl' : 'bl');
  const xTicks: number[] = [];
  for (let v = Math.ceil(x0 * 10) / 10; v <= x1 + 1e-9; v += 0.1) xTicks.push(v);
  const yTicks: number[] = [];
  for (let v = Math.ceil(y0 * 10) / 10; v <= y1 + 1e-9; v += 0.1) yTicks.push(v);

  const pts: ScatterPoint[] = L.map((o, i) => ({
    ...o,
    px: x(px[i]!),
    py: y(py[i]!),
    r: NAR ? 4 + 8 * Math.sqrt(o.n / mx) : 5 + 11 * Math.sqrt(o.n / mx),
    q: qOf(px[i]!, py[i]!),
  }));
  pts.sort((a, c) => c.r - a.r);
  const drawn = [...pts];
  const labels = placeLabels(pts, { NAR, l, r, tp, b, W, H, xRight: x(x1), yAV: y(AV) }, nameLen);
  return { NAR, l, r, tp, b, W, H, x0, x1, y0, y1, x, y, xTicks, yTicks, pts: drawn, labels };
}

type Box = [number, number, number, number];
export interface LabelArea {
  NAR: boolean;
  l: number;
  r: number;
  tp: number;
  b: number;
  W: number;
  H: number;
  /** Правый край графика и высота моей средней линии: туда не лезть (там плашка «мой средний»). */
  xRight: number;
  yAV: number;
}
/**
 * Подписи точек: по убыванию числа игр (на узком экране — до 12), каждой — первое свободное место
 * из шести вокруг точки: внутри графика, не на плашке «мой средний», не на других подписях и чужих точках.
 * pts — в порядке отрисовки (по убыванию радиуса); сам массив не меняется.
 */
export function placeLabels(pts: ScatterPoint[], a: LabelArea, nameLen: (k: PlayerKey) => number): { k: PlayerKey; x: number; y: number }[] {
  const { NAR, l, r, tp, b, W, H, xRight, yAV } = a;
  const placed: Box[] = pts.map((o) => [o.px - o.r, o.py - o.r, o.px + o.r, o.py + o.r]);
  const lab: Box[] = [];
  const out: { k: PlayerKey; x: number; y: number }[] = [];
  [...pts]
    .sort((p, q) => q.n - p.n)
    .slice(0, NAR ? 12 : 999)
    .forEach((o) => {
      const w = nameLen(o.k) * (NAR ? 6.4 : 7.2) + 4;
      const h = 14;
      const cands: [number, number][] = [
        [o.px + o.r + 4, o.py + 5],
        [o.px - o.r - 4 - w, o.py + 5],
        [o.px - w / 2, o.py - o.r - 4],
        [o.px - w / 2, o.py + o.r + 14],
        [o.px + o.r + 2, o.py - o.r],
        [o.px - o.r - w, o.py + o.r + 10],
      ];
      const ok = ([x, c]: [number, number]) =>
        x >= l &&
        !(!NAR && x + w > xRight - 124 && c > yAV - 36 && c - h < yAV - 10) &&
        x + w <= W - r &&
        c - h >= tp &&
        c <= H - b &&
        !lab.some((p) => x < p[2] && x + w > p[0] && c - h < p[3] && c > p[1]) &&
        !placed.some(
          (p) =>
            x < p[2] - 2 &&
            x + w > p[0] + 2 &&
            c - h < p[3] - 2 &&
            c > p[1] + 2 &&
            !(Math.abs((p[0] + p[2]) / 2 - o.px) < 0.1 && Math.abs((p[1] + p[3]) / 2 - o.py) < 0.1),
        );
      const c = cands.find(ok);
      if (!c) return;
      lab.push([c[0], c[1] - h, c[0] + w, c[1]]);
      out.push({ k: o.k, x: c[0], y: c[1] });
    });
  return out;
}

export interface Bubble extends Partner {
  x: number;
  y: number;
  r: number;
}
/**
 * «Круг соседей»: 40 самых частых соседей, размер — игр вместе. Начало — спираль, затем 300 шагов:
 * притяжение к центру и расталкивание пересекающихся кружков (зазор 3 px).
 */
export function bubbleLayout(all: Partner[], W: number, H: number): Bubble[] {
  const cx = W / 2;
  const cy = H / 2;
  const L = all.slice(0, 40);
  if (!L.length) return [];
  const mx = L[0]!.n;
  const scale = Math.min(W, H) / 11;
  const B: Bubble[] = L.map((o, i) => {
    const r = Math.max(10, scale * Math.sqrt(o.n / mx));
    const a = i * 2.4;
    const d = (6 * Math.sqrt(i) * scale) / 6;
    return { ...o, r, x: cx + d * Math.cos(a), y: cy + d * Math.sin(a) };
  });
  for (let it = 0; it < 300; it++) {
    B.forEach((q) => {
      q.x += (cx - q.x) * 0.02;
      q.y += (cy - q.y) * 0.02;
    });
    for (let i = 0; i < B.length; i++) {
      for (let j = i + 1; j < B.length; j++) {
        const a = B[i]!;
        const c = B[j]!;
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const need = a.r + c.r + 3;
        if (d < need) {
          const f = (need - d) / d / 2;
          a.x -= dx * f;
          a.y -= dy * f;
          c.x += dx * f;
          c.y += dy * f;
        }
      }
    }
  }
  return B;
}

export interface FormLayout {
  l: number;
  r: number;
  tp: number;
  b: number;
  W: number;
  H: number;
  x: (d: string) => number;
  y: (v: number) => number;
  /** Точки скользящего окна: [дата, доля, индекс]. */
  P: [string, number, number][];
  /** Границы лет (1 января) внутри периода. */
  years: number[];
  /** Подписать дату первой игры у левого края (если до первой границы года хватает места). */
  firstDate: boolean;
  best: [string, number, number];
  worst: [string, number, number];
  last: [string, number, number];
  /** Прозрачные точки для подсказок (не больше ~80). */
  hover: [string, number, number][];
}
/**
 * Форма во времени: ось X — даты всех игр M (от первой до последней), линия — скользящий процент побед
 * за w игр по играм G (выбранная роль). null — игр меньше w.
 */
export function formLayout(M: Pick<MyGame, 'date' | 'won'>[], G: Pick<MyGame, 'date' | 'won'>[], w: number, W: number, H: number): FormLayout | null {
  const l = 44;
  const r = 70;
  const tp = 14;
  const b = 30;
  if (G.length < w || !M.length) return null;
  const d0 = new Date(M[0]!.date).getTime();
  const d1 = Math.max(d0 + 864e5, new Date(M.at(-1)!.date).getTime());
  const x = (d: string) => l + ((new Date(d).getTime() - d0) / (d1 - d0)) * (W - l - r);
  const y = (v: number) => tp + (1 - v) * (H - tp - b);
  const years: number[] = [];
  for (let yy = new Date(d0).getFullYear() + 1; yy <= new Date(d1).getFullYear(); yy++) years.push(yy);
  const fy = new Date(d0).getFullYear() + 1;
  const firstDate = fy > new Date(d1).getFullYear() || x(fy + '-01-01') - l > 95;
  const P = rolling(G, w);
  const best = P.reduce((a, c) => (c[1] > a[1] ? c : a));
  const worst = P.reduce((a, c) => (c[1] < a[1] ? c : a));
  const hover = P.filter((_, i) => i % Math.max(1, Math.round(P.length / 80)) === 0);
  return { l, r, tp, b, W, H, x, y, P, years, firstDate, best, worst, last: P.at(-1)!, hover };
}
