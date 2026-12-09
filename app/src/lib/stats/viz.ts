// Расчёты раздела «Визуализации» (перенос из site/index.html: hue, wedge, rolling, profile, partners,
// drawTable/drawCal/drawRadar/netSummary/pairDetail — только числа, без разметки).
import { avg, team } from '../format';
import { isGuest } from '../players';
import type { Game, MyGame, PlayerKey, Role } from '../types';

/** Цвет по доле побед p при n играх: серый, если игр меньше min; иначе от красного (0) к зелёному (1). */
export const hue = (p: number, n: number, min = 3): string => {
  if (n < min) return 'color-mix(in srgb,var(--ink) 14%,transparent)';
  const d = Math.min(1, Math.abs(p - 0.5) * 2.4);
  return `hsl(${p >= 0.5 ? 140 : 355} ${Math.round(8 + 62 * d)}% ${Math.round(40 + 6 * d)}%)`;
};

/** Путь сектора кольца: радиусы r0..r1, углы a0..a1. */
export function wedge(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  const lg = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)} A${r1},${r1} 0 ${lg} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0},${r0} 0 ${lg} 0 ${p(r0, a0)} Z`;
}

/** Ключ игрока из строки (S.vsel, S.vcmp): цифры → uid, иначе как есть (f:<ник>). */
export const pk = (v: string): PlayerKey => (/^\d+$/.test(v) ? +v : (v as PlayerKey));

/** Скользящий процент побед: [дата, доля за последние w игр, индекс игры]. */
export function rolling(arr: Pick<MyGame, 'date' | 'won'>[], w: number): [string, number, number][] {
  const out: [string, number, number][] = [];
  let s = 0;
  arr.forEach((g, i) => {
    s += +g.won;
    if (i >= w) s -= +arr[i - w]!.won;
    if (i >= Math.min(w, arr.length) - 1) out.push([g.date, s / Math.min(w, i + 1), i]);
  });
  return out;
}

/** Профиль игрока k по играм G: % побед мирным/шерифом/мафией/доном, выживание 1-й ночи за город, доп. баллы (0..1). */
export function profile(G: Game[], k: PlayerKey): number[] {
  const mine = G.filter((g) => g.seats.some((s) => s.k === k)).map((g) => {
    const s = g.seats.find((x) => x.k === k)!;
    return { role: s.r, won: team(s.r) === g.win, fk: s.fk, ex: s.ex };
  });
  const wr = (r: Role) => {
    const a = mine.filter((g) => g.role === r);
    return a.length ? a.filter((g) => g.won).length / a.length : 0;
  };
  const red = mine.filter((g) => g.role < 3);
  return [
    wr(1),
    wr(2),
    wr(3),
    wr(4),
    red.length ? 1 - red.filter((g) => g.fk).length / red.length : 0,
    Math.max(0, Math.min(1, avg(mine.map((g) => g.ex)) / 0.5)),
  ];
}

/** Средний игрок клуба по тем же осям (серая область радара). */
export function clubProfile(A: Game[]): number[] {
  const club = ([1, 2, 3, 4] as const).map((r) => {
    let n = 0;
    let w = 0;
    A.forEach((g) =>
      g.seats.forEach((s) => {
        if (s.r === r) {
          n++;
          w += +(team(s.r) === g.win);
        }
      }),
    );
    return n ? w / n : 0;
  });
  let rn = 0;
  let rk = 0;
  const ex: number[] = [];
  A.forEach((g) =>
    g.seats.forEach((s) => {
      if (s.r < 3) {
        rn++;
        rk += s.fk;
      }
      ex.push(s.ex);
    }),
  );
  club.push(rn ? 1 - rk / rn : 0, Math.min(1, avg(ex) / 0.5));
  return club;
}

export interface Partner {
  k: PlayerKey;
  /** Игр за одним столом. */
  n: number;
  /** В одной команде: игр и моих побед. */
  sn: number;
  sw: number;
  /** Друг против друга: игр и моих побед. */
  on: number;
  ow: number;
}

/** Соседи по столу игрока me по убыванию числа общих игр. */
export function partners(M: MyGame[], me: PlayerKey): Partner[] {
  const P = new Map<PlayerKey, Partner>();
  M.forEach((g) => {
    const mt = team(g.role);
    g.seats.forEach((x) => {
      if (x.k === me || isGuest(x.k)) return;
      const o = P.get(x.k) || { k: x.k, n: 0, sn: 0, sw: 0, on: 0, ow: 0 };
      o.n++;
      if (team(x.r) === mt) {
        o.sn++;
        o.sw += +g.won;
      } else {
        o.on++;
        o.ow += +g.won;
      }
      P.set(x.k, o);
    });
  });
  return [...P.values()].sort((a, b) => b.n - a.n);
}

export interface SeatRow {
  n: number;
  w: number;
  /** Сколько раз убит первым. */
  k: number;
}
/** Игровой стол: по каждому из 10 мест — игр, побед, убит первым (vr — роль, 0 = все). */
export function tableRows(M: MyGame[], vr: number): SeatRow[] {
  return [...Array(10)].map((_, i) => {
    const a = M.filter((g) => g.mi === i && (vr === 0 || g.role === vr));
    return { n: a.length, w: a.filter((g) => g.won).length, k: a.filter((g) => g.fk).length };
  });
}

/** Доля для цвета сектора: % побед, а в режиме «убит первым» — около 10% серый, реже зелёный, чаще красный. */
export function seatShare(r: SeatRow, mode: string): number {
  return mode === 'fk' ? (r.n ? Math.max(0, Math.min(1, 0.5 - (r.k / r.n - 0.1) * 2.5)) : 0) : r.n ? r.w / r.n : 0;
}

export interface Calendar {
  /** Дата → [игр, побед]. */
  byD: Record<string, [number, number]>;
  /** Годы по убыванию. */
  years: string[];
}
export function calendar(M: MyGame[]): Calendar {
  const byD: Record<string, [number, number]> = {};
  M.forEach((g) => {
    const o = (byD[g.date] = byD[g.date] || [0, 0]);
    o[0]++;
    o[1] += +g.won;
  });
  const years = [...new Set(M.map((g) => g.date.slice(0, 4)))].sort().reverse();
  return { byD, years };
}

export interface CalYear {
  cells: { key: string; col: number; row: number; o: [number, number] | undefined }[];
  /** Колонка начала каждого месяца (0..11). */
  months: number[];
  /** Вечеров, игр, побед за год. */
  ev: number;
  gg: number;
  ww: number;
}
/** Раскладка года календаря: колонка — неделя (с понедельника), строка — день недели. */
export function calYear(yy: string, byD: Calendar['byD']): CalYear {
  const start = new Date(yy + '-01-01T12:00:00');
  const off = (start.getDay() + 6) % 7;
  const days = (+new Date(+yy + 1 + '-01-01T12:00:00') - +start) / 864e5;
  const cells: CalYear['cells'] = [];
  let ev = 0;
  let ww = 0;
  let gg = 0;
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 864e5);
    const key = d.toISOString().slice(0, 10);
    const o = byD[key];
    if (o) {
      ev++;
      gg += o[0];
      ww += o[1];
    }
    cells.push({ key, col: Math.floor((i + off) / 7), row: (i + off) % 7, o });
  }
  const months = [...Array(12)].map((_, mi) => {
    const i = (+new Date(+yy, mi, 1, 12) - +start) / 864e5;
    return Math.floor((i + off) / 7);
  });
  return { cells, months, ev, gg, ww };
}

export interface SkewPartner extends Partner {
  d: number;
}
export interface NetSummary {
  /** Мой средний процент побед (доля). */
  AV: number;
  /** Побед и игр. */
  w: number;
  n: number;
  skew: SkewPartner[];
  /** Главный перекос (|d| ≥ 0,15) или null. */
  sk: SkewPartner | null;
  bestP: Partner[];
  worstP: Partner[];
  hardO: Partner[];
  easyO: Partner[];
  green: Partner[];
  neutral: Partner[];
}
/** «Что это значит»: группы партнёров и соперников относительно моего среднего; null — нет игр. */
export function netSummary(M: MyGame[], me: PlayerKey): NetSummary | null {
  if (!M.length) return null;
  const w = M.filter((g) => g.won).length;
  const AV = w / M.length;
  const L = partners(M, me);
  const big = L.filter((o) => o.sn >= 10 && o.on >= 10);
  const skew = [...big].map((o) => ({ ...o, d: o.ow / o.on - o.sw / o.sn })).sort((a, b) => Math.abs(b.d) * Math.sqrt(b.n) - Math.abs(a.d) * Math.sqrt(a.n));
  const bestP = L.filter((o) => o.sn >= 15 && o.sw / o.sn >= AV + 0.07)
    .sort((a, b) => b.sw / b.sn - a.sw / a.sn)
    .slice(0, 4);
  const worstP = L.filter((o) => o.sn >= 15 && o.sw / o.sn <= AV - 0.08)
    .sort((a, b) => a.sw / a.sn - b.sw / b.sn)
    .slice(0, 4);
  const hardO = L.filter((o) => o.on >= 15 && o.ow / o.on <= AV - 0.08)
    .sort((a, b) => a.ow / a.on - b.ow / b.on)
    .slice(0, 4);
  const easyO = L.filter((o) => o.on >= 15 && o.ow / o.on >= AV + 0.08)
    .sort((a, b) => b.ow / b.on - a.ow / a.on)
    .slice(0, 4);
  const green = L.filter((o) => o.sn >= 15 && o.on >= 15 && o.sw / o.sn >= AV + 0.04 && o.ow / o.on >= AV + 0.04).slice(0, 4);
  const neutral = L.slice(0, 8)
    .filter((o) => Math.abs(o.sw / o.sn - AV) < 0.04 && Math.abs(o.ow / o.on - AV) < 0.04)
    .slice(0, 4);
  const sk = skew.find((o) => Math.abs(o.d) >= 0.15) ?? null;
  return { AV, w, n: M.length, skew, sk, bestP, worstP, hardO, easyO, green, neutral };
}

/** Строки подробностей пары: русская подпись (ключ перевода) и игры. */
export const PAIR_ROWS: [label: string, f: (g: MyGame, his: Role) => boolean][] = [
  ['Всего за одним столом', () => true],
  ['В одной команде', (g, h) => team(h) === team(g.role)],
  ['· оба красные', (g, h) => g.role < 3 && h < 3],
  ['· оба чёрные (вместе в мафии)', (g, h) => g.role >= 3 && h >= 3],
  ['Против него', (g, h) => team(h) !== team(g.role)],
  ['· я красный, он чёрный', (g, h) => g.role < 3 && h >= 3],
  ['· я чёрный, он красный', (g, h) => g.role >= 3 && h < 3],
  ['· он дон, я красный', (g, h) => h === 4 && g.role < 3],
  ['· я дон, он красный', (g, h) => g.role === 4 && h < 3],
  ['· я дон, он шериф', (g, h) => g.role === 4 && h === 2],
];

export interface PairDetail {
  rows: { label: string; n: number; w: number }[];
  /** Он доном убил меня первым / я доном убил его первым. */
  hk: number;
  ik: number;
  /** Последние 5 общих игр, новые первыми: игра и его роль. */
  last: { g: MyGame; his: Role }[];
}
/** Подробности пары me–k по играм M; null, если общих игр нет. */
export function pairDetail(M: MyGame[], k: PlayerKey): PairDetail | null {
  const G = M.filter((g) => g.seats.some((s) => s.k === k));
  if (!G.length) return null;
  const his = (g: MyGame) => g.seats.find((s) => s.k === k)!;
  const rows = PAIR_ROWS.map(([label, f]) => {
    const a = G.filter((g) => f(g, his(g).r));
    return { label, n: a.length, w: a.filter((g) => g.won).length };
  });
  const hk = G.filter((g) => his(g).r === 4 && g.role < 3 && g.fk).length;
  const ik = G.filter((g) => g.role === 4 && his(g).fk).length;
  const last = G.slice(-5)
    .reverse()
    .map((g) => ({ g, his: his(g).r }));
  return { rows, hk, ik, last };
}
