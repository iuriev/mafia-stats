// «Подготовка к игре»: разбор списка, модель игрока, симуляция вечера, факты, состав за столом, советы.
// Перенос fcLines/fcStats/fcModel/rng32/fcSim/forecast/fcFacts/fcLineup/fcTips из site/private.js.
// Расчёты совпадают со старыми до бита (эталоны app/src/test/golden/forecast.json).
import type { TFunction } from 'i18next';
import { team } from '../../lib/format';
import { fcMatch, type NickHit } from '../../lib/nick';
import { fromCode } from '../../lib/players';
import type { Game, MyGame, NickCtx, PlayerKey, Role } from '../../lib/types';

import { K } from './k';

const ROLES4: Role[] = [1, 2, 3, 4];

/** Список игроков из вставленного текста: по строкам/запятым, без номеров, маркеров, кавычек и повторов. */
export function fcLines(t: string | null | undefined): string[] {
  const seen = new Set<string>();
  return String(t || '')
    .split(/[\n,;]+/)
    .map((x) =>
      x
        .replace(/^\s*[-•*–]?\s*\d+(?:[.):-]\s*|\s+)/, '')
        .replace(/^\s*[-•*–]\s*/, '')
        .replace(/[«»"`]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((x) => x && !seen.has(x.toLowerCase()) && !!seen.add(x.toLowerCase()));
}

export const lgt = (p: number) => Math.log(p / (1 - p));
export const sig = (x: number) => 1 / (1 + Math.exp(-x));

/** По ролям: [игр, побед, допы в победах, допы в поражениях, 0]. */
export type RoleAcc = Record<Role, number[]>;
export type PlayerAcc = RoleAcc & { g: number };
export interface FcStats {
  /** Клуб по ролям. */
  C: RoleAcc;
  P: Map<PlayerKey, PlayerAcc>;
  /** Доля побед города. */
  red: number;
}

const mk = (): RoleAcc => ({ 1: [0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0], 3: [0, 0, 0, 0, 0], 4: [0, 0, 0, 0, 0] });
const statsCache = new WeakMap<Game[], FcStats>();
/** Статистика по ролям для клуба и каждого игрока по играм выборки A (кэш на массив A). */
export function fcStats(A: Game[]): FcStats {
  const hit = statsCache.get(A);
  if (hit) return hit;
  const C = mk(),
    P = new Map<PlayerKey, PlayerAcc>();
  let red = 0,
    tot = 0;
  for (const g of A) {
    if (!g.win) continue;
    tot++;
    if (g.win === 1) red++;
    for (const s of g.seats) {
      if (!s.r) continue;
      const w = team(s.r) === g.win;
      let p = P.get(s.k);
      if (!p) {
        p = Object.assign(mk(), { g: 0 });
        P.set(s.k, p);
      }
      p.g++;
      for (const o of [C, p]) {
        const a = o[s.r];
        a[0]!++;
        if (w) {
          a[1]!++;
          a[2]! += s.ex;
        } else a[3]! += s.ex;
      }
    }
  }
  const r = { C, P, red: tot ? red / tot : 0.45 };
  statsCache.set(A, r);
  return r;
}

export interface RoleModel {
  /** Сила в роли (логит относительно клуба). */
  sk: number;
  exW: number;
  exL: number;
  n: number;
  w: number;
}
export interface FcModel {
  g: number;
  r: Record<Role, RoleModel>;
  wr: number | null;
}

/** Модель игрока (k = null — средний игрок клуба): процент побед по ролям, подтянутый к клубу. */
export function fcModel(st: FcStats, k: PlayerKey | null): FcModel {
  const { C, P } = st;
  const p = k == null ? null : P.get(k);
  const M = 12,
    MX = 6;
  const r = {} as Record<Role, RoleModel>;
  for (const ro of ROLES4) {
    const c = C[ro];
    const cp = c[0] ? c[1]! / c[0] : 0.5,
      cW = c[1] ? c[2]! / c[1] : 0,
      cL = c[0]! - c[1]! ? c[3]! / (c[0]! - c[1]!) : 0;
    const a = p ? p[ro] : [0, 0, 0, 0];
    const pr = (a[1]! + M * cp) / (a[0]! + M);
    r[ro] = {
      sk: lgt(Math.min(0.97, Math.max(0.03, pr))) - lgt(cp),
      exW: (a[2]! + MX * cW) / (a[1]! + MX),
      exL: (a[3]! + MX * cL) / (a[0]! - a[1]! + MX),
      n: a[0]!,
      w: a[1]!,
    };
  }
  return { g: p ? p.g : 0, r, wr: p ? ROLES4.reduce((x, ro) => x + p[ro][1]!, 0) / p.g : null };
}

/** Генератор mulberry32 (как rng32 в старом коде). */
export function rng32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimRow {
  k: PlayerKey | null;
  i: number;
  m: FcModel;
  /** Средние баллы за вечер. */
  mean: number;
  p10: number;
  p90: number;
  /** Вероятность каждого места. */
  pd: number[];
  p1: number;
  top3: number;
  ep: number;
  gwr: number;
  gp: number;
}

export const SEED = 20261202;
/** N раз «проигрывает» вечер из G игр; keys — игроки (null — новичок, играет как средний). */
export function fcSim(st: FcStats, keys: (PlayerKey | null)[], G: number, N = 4000): SimRow[] {
  const n = keys.length,
    R = rng32(SEED),
    mods = keys.map((k) => fcModel(st, k)),
    avgM = fcModel(st, null),
    base = lgt(st.red);
  const tot = keys.map(() => new Float32Array(N)),
    place = keys.map(() => new Float64Array(n)),
    wins = new Float64Array(n),
    played = new Float64Array(n);
  const ROLES: Role[] = [1, 1, 1, 1, 1, 1, 2, 3, 3, 4];
  for (let s = 0; s < N; s++) {
    const pts = new Float64Array(n),
      cnt = new Float64Array(n);
    for (let gi = 0; gi < G; gi++) {
      let table: number[];
      if (n <= 10) table = [...Array(n).keys()];
      else
        table = [...Array(n).keys()]
          .map((i): [number, number] => [cnt[i]! + R() * 0.9, i])
          .sort((a, b) => a[0] - b[0])
          .slice(0, 10)
          .map((x) => x[1]);
      while (table.length < 10) table.push(-1);
      const rl = ROLES.slice();
      for (let i = 9; i > 0; i--) {
        const j = Math.floor(R() * (i + 1));
        [rl[i], rl[j]] = [rl[j]!, rl[i]!];
      }
      let L = base;
      table.forEach((pi, i) => {
        const m = pi < 0 ? avgM : mods[pi]!;
        const sk = m.r[rl[i]!].sk;
        L += rl[i]! >= 3 ? -sk : sk;
      });
      const win = R() < sig(L) ? 1 : 2;
      table.forEach((pi, i) => {
        if (pi < 0) return;
        const m = mods[pi]!.r[rl[i]!];
        const w = team(rl[i]!) === win;
        pts[pi]! += (w ? 1 : 0) + (w ? m.exW : m.exL);
        cnt[pi]!++;
        if (w) wins[pi]!++;
        played[pi]!++;
      });
    }
    const ord = [...Array(n).keys()].map((i): [number, number] => [pts[i]! + R() * 1e-6, i]).sort((a, b) => b[0] - a[0]);
    ord.forEach(([, i], pl) => {
      place[i]![pl]!++;
      tot[i]![s] = pts[i]!;
    });
  }
  return keys.map((k, i) => {
    const t = Array.from(tot[i]!).sort((a, b) => a - b);
    const mean = t.reduce((a, b) => a + b, 0) / N;
    const pd = Array.from(place[i]!).map((x) => x / N);
    return {
      k,
      i,
      m: mods[i]!,
      mean,
      p10: t[Math.floor(N * 0.1)]!,
      p90: t[Math.floor(N * 0.9)]!,
      pd,
      p1: pd[0]!,
      top3: pd.slice(0, 3).reduce((a, b) => a + b, 0),
      ep: pd.reduce((a, p, j) => a + p * (j + 1), 0),
      gwr: played[i] ? wins[i]! / played[i]! : 0,
      gp: played[i]! / N,
    };
  });
}

/* ---------------- состав из списка ---------------- */

export type LineState = 'ok' | 'mb' | 'new' | 'no';
export interface Line {
  q: string;
  c: NickHit[];
  k: PlayerKey | null;
  st: LineState;
  dup?: boolean;
}

/** Строки списка → игроки: ручной выбор (fpick) важнее; ≥0.9 — узнал, ≥0.6 — «проверь», иначе не нашёл. */
export function fcResolve(c: NickCtx, lines: string[], fpick: Record<string, string>): { rows: Line[]; keys: PlayerKey[]; newbies: Line[] } {
  const rows = lines.map((q): Line => {
    const cand = fcMatch(c, q);
    const pick = fpick[q];
    let k: PlayerKey | null = null,
      st: LineState;
    if (pick !== undefined && pick !== '' && pick !== 'none') {
      k = fromCode(c, pick);
      st = 'ok';
    } else if (pick === 'none') {
      k = null;
      st = 'new';
    } else if (cand[0] && cand[0].sc >= 0.9) {
      k = cand[0].k;
      st = 'ok';
    } else if (cand[0] && cand[0].sc >= 0.6) {
      k = cand[0].k;
      st = 'mb';
    } else st = 'no';
    return { q, c: cand, k, st };
  });
  const keys: PlayerKey[] = [];
  for (const r of rows) {
    if (r.k != null && keys.includes(r.k)) r.dup = true;
    else if (r.k != null) keys.push(r.k);
  }
  return { rows, keys, newbies: rows.filter((r) => r.k == null) };
}

/* ---------------- факты ---------------- */

/** Параметр фразы: число/строка или игрок (b — жирным, p — просто имя). */
export type FactVal = string | number | { b: PlayerKey } | { p: PlayerKey } | { raz: number } | { gam: number } | { role: Role };
export interface Fact {
  k: PlayerKey;
  /** Ярлык (ключ перевода). */
  type: string;
  /** up/dn/nv — закономерности (fcFacts), jb — юбилей (fcJubilees). */
  cls: 'up' | 'dn' | 'nv' | 'jb';
  score: number;
  /** Фраза (ключ перевода с {{параметрами}}). */
  tpl: string;
  v: Record<string, FactVal>;
}

/** Роль в творительном падеже (ключи перевода). */
export const RI: Record<Role, string> = { 1: K('мирным'), 2: K('шерифом'), 3: K('мафией'), 4: K('доном') };

const P1 = (x: number) => Math.round(x * 100) + '%';
const z = (w: number, n: number, p: number) => (n ? (w - n * p) / Math.sqrt(n * p * (1 - p) || 1e-9) : 0);

export interface FactsOut {
  F: Fact[];
  /** Порядок показа: по оценке, сначала не больше двух фактов на игрока. */
  out: Fact[];
}

/** Необычные закономерности сегодняшних игроков; null — меньше двух известных игроков. */
export function fcFacts(A: Game[], keys: (PlayerKey | null)[]): FactsOut | null {
  const ks = keys.filter((k): k is PlayerKey => k != null);
  if (ks.length < 2) return null;
  const { C } = fcStats(A);
  const set = new Set(ks);
  const clubR = {} as Record<Role, number>;
  for (const r of ROLES4) clubR[r] = C[r][0] ? C[r][1]! / C[r][0] : 0.5;
  interface PO {
    n: number;
    w: number;
    role: Record<Role, [number, number]>;
    seat: [number, number][];
    cell: Record<Role, [number, number]>[];
    rn: number;
    fk: number;
    dn: number;
    ds: number;
    res: boolean[];
  }
  const r2 = (): Record<Role, [number, number]> => ({ 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] });
  const P = new Map<PlayerKey, PO>();
  for (const k of ks)
    P.set(k, {
      n: 0,
      w: 0,
      role: r2(),
      seat: [...Array(10)].map((): [number, number] => [0, 0]),
      cell: [...Array(10)].map(r2),
      rn: 0,
      fk: 0,
      dn: 0,
      ds: 0,
      res: [],
    });
  const pair = new Map<string, { a: PlayerKey; b: PlayerKey; n: number; w: number }>();
  const tab = new Map<string, { a: PlayerKey; b: PlayerKey; n: number; bb: number; ab: number; bbk: number }>();
  const tgt = new Map<string, { d: PlayerKey; v: PlayerKey; n: number; k: number }>();
  let cRed = 0,
    cFk = 0,
    cDon = 0,
    cDs = 0;
  for (const g of A) {
    if (!g.win) continue;
    const fkS = g.seats.find((s) => s.fk);
    g.seats.forEach((s, i) => {
      const won = team(s.r) === g.win;
      if (s.r < 3) {
        cRed++;
        if (s.fk) cFk++;
      }
      if (s.r === 4) {
        cDon++;
        if (fkS && fkS.r === 2) cDs++;
      }
      const o = P.get(s.k);
      if (!o) return;
      o.n++;
      if (won) o.w++;
      o.role[s.r][0]++;
      if (won) o.role[s.r][1]++;
      o.seat[i]![0]++;
      if (won) o.seat[i]![1]++;
      o.cell[i]![s.r][0]++;
      if (won) o.cell[i]![s.r][1]++;
      if (s.r < 3) {
        o.rn++;
        if (s.fk) o.fk++;
      }
      if (s.r === 4) {
        o.dn++;
        if (fkS && fkS.r === 2) o.ds++;
      }
      o.res.push(won);
    });
    const here = g.seats.filter((s) => set.has(s.k));
    const dn = here.find((s) => s.r === 4);
    if (dn)
      for (const s of here)
        if (s.r < 3) {
          const id = String(dn.k) + '>' + String(s.k);
          const o = tgt.get(id) || { d: dn.k, v: s.k, n: 0, k: 0 };
          o.n++;
          if (s.fk) o.k++;
          tgt.set(id, o);
        }
    for (let a = 0; a < here.length; a++)
      for (let b = a + 1; b < here.length; b++) {
        const x = here[a]!,
          y = here[b]!;
        {
          const id = [x.k, y.k].map(String).sort().join('|');
          const o = tab.get(id) || { a: x.k, b: y.k, n: 0, bb: 0, ab: 0, bbk: 0 };
          o.n++;
          const xa = String(x.k) === String(o.a);
          const ra = xa ? x.r : y.r,
            rb = xa ? y.r : x.r;
          if (ra >= 3) o.ab++;
          if (rb >= 3) o.bbk++;
          if (x.r >= 3 && y.r >= 3) o.bb++;
          tab.set(id, o);
        }
        if (team(x.r) !== team(y.r)) continue;
        const id = [x.k, y.k].map(String).sort().join('|');
        const o = pair.get(id) || { a: x.k, b: y.k, n: 0, w: 0 };
        o.n++;
        if (team(x.r) === g.win) o.w++;
        pair.set(id, o);
      }
  }
  const RP: Record<Role, number> = { 1: 0.6, 2: 0.1, 3: 0.2, 4: 0.1 };
  const F: Fact[] = [];
  const add = (k: PlayerKey, type: string, cls: Fact['cls'], score: number, tpl: string, v: Record<string, FactVal>) => F.push({ k, type, cls, score, tpl, v });
  P.forEach((o, k) => {
    if (!o.n) return;
    const avg = o.w / o.n;
    const A_ = { b: k };
    o.seat.forEach(([n], i) => {
      if (n < 6) return;
      for (const r of [2, 3, 4, 1] as Role[]) {
        if (o.cell[i]![r][0]) continue;
        const p0 = Math.pow(1 - RP[r], n);
        if (p0 <= 0.15)
          add(k, K('Ни разу'), 'nv', Math.sqrt(-2 * Math.log(p0)), K('{{A}} {{n}} сидел на {{slot}}-м слоте и ни разу не был {{role}}.'), {
            A: A_,
            n: { raz: n },
            slot: i + 1,
            role: { role: r },
          });
      }
    });
    o.seat.forEach(([n, w], i) => {
      if (n < 12) return;
      const zz = z(w, n, avg);
      if (Math.abs(zz) >= 2)
        add(
          k,
          zz > 0 ? K('Счастливый слот') : K('Неудачный слот'),
          zz > 0 ? 'up' : 'dn',
          Math.abs(zz),
          K('{{A}} на {{slot}}-м слоте выигрывает {{p}} ({{w}} из {{n}}) при своих обычных {{avg}}.'),
          { A: A_, slot: i + 1, p: P1(w / n), w, n, avg: P1(avg) },
        );
    });
    o.cell.forEach((c, i) =>
      ROLES4.forEach((r) => {
        const [n, w] = c[r];
        if (n < 5) return;
        const rn = o.role[r][0],
          own = rn ? (o.role[r][1] + 2 * clubR[r]) / (rn + 2) : clubR[r];
        const zz = z(w, n, own);
        if (Math.abs(zz) >= 2.3 && (w === n || w === 0 || Math.abs(w / n - own) >= 0.35))
          add(k, K('Слот + роль'), zz > 0 ? 'up' : 'dn', Math.abs(zz) * 0.9, K('{{A}} {{role}} на {{slot}}-м слоте: {{w}} из {{n}} побед.'), {
            A: A_,
            role: { role: r },
            slot: i + 1,
            w,
            n,
          });
      }),
    );
    if (o.rn >= 15 && cRed) {
      const p = cFk / cRed,
        zz = z(o.fk, o.rn, p);
      if (Math.abs(zz) >= 2)
        add(
          k,
          K('Отстрел'),
          zz > 0 ? 'dn' : 'up',
          Math.abs(zz),
          zz > 0
            ? K('{{A}} убивают первым в {{p}} игр за город ({{w}} из {{n}}) — в клубе обычно {{c}}.')
            : K('{{A}} почти не убивают первым: {{p}} игр за город ({{w}} из {{n}}) при клубных {{c}}.'),
          { A: A_, p: P1(o.fk / o.rn), w: o.fk, n: o.rn, c: P1(p) },
        );
    }
    if (o.dn >= 8 && cDon) {
      const p = cDs / cDon,
        zz = z(o.ds, o.dn, p);
      if (zz >= 2)
        add(
          k,
          K('Нюх на шерифа'),
          'up',
          zz,
          K('{{A}} доном убивает шерифа первой ночью в {{w}} из {{n}} игр ({{p}}) — в клубе {{c}}. Шерифу рядом с ним опасно.'),
          { A: A_, w: o.ds, n: o.dn, p: P1(o.ds / o.dn), c: P1(p) },
        );
    }
    const R = o.res;
    if (R.length >= 5) {
      const last = R[R.length - 1]!;
      let s = 0;
      for (let i = R.length - 1; i >= 0 && R[i] === last; i--) s++;
      const pr = last ? avg : 1 - avg;
      const p0 = Math.pow(pr, s);
      if (s >= 4 && p0 <= 0.08)
        add(
          k,
          K('Серия'),
          last ? 'up' : 'dn',
          Math.sqrt(-2 * Math.log(p0)) * 0.9,
          last ? K('{{A}} выиграл {{s}} последних игр подряд.') : K('{{A}} проиграл {{s}} последних игр подряд.'),
          { A: A_, s },
        );
    }
    if (R.length >= 60) {
      const l = R.slice(-20),
        lw = l.filter(Boolean).length,
        zz = z(lw, 20, avg);
      if (Math.abs(zz) >= 2)
        add(
          k,
          K('Форма'),
          zz > 0 ? 'up' : 'dn',
          Math.abs(zz) * 0.9,
          zz > 0
            ? K('{{A}} в последних 20 играх — {{p}} побед, а обычно {{avg}}. На подъёме.')
            : K('{{A}} в последних 20 играх — {{p}} побед, а обычно {{avg}}. Сейчас не его полоса.'),
          { A: A_, p: P1(lw / 20), avg: P1(avg) },
        );
    }
  });
  pair.forEach((o) => {
    if (o.n < 8) return;
    const pa = P.get(o.a)!,
      pb = P.get(o.b)!;
    const base = (pa.w / pa.n + pb.w / pb.n) / 2;
    const zz = z(o.w, o.n, base);
    if (Math.abs(zz) >= 2)
      add(
        o.a,
        K('Пара'),
        zz > 0 ? 'up' : 'dn',
        Math.abs(zz),
        zz > 0
          ? K('{{A}} и {{B}} в одной команде: {{w}} из {{n}} побед ({{p}}). Если окажутся вместе — сильная связка.')
          : K('{{A}} и {{B}} в одной команде: {{w}} из {{n}} побед ({{p}}). Вместе у них не складывается.'),
        { A: { b: o.a }, B: { b: o.b }, w: o.w, n: o.n, p: P1(o.w / o.n) },
      );
  });
  tab.forEach((o) => {
    if (o.bb || o.n < 15) return;
    const lo = Math.min(o.ab, o.bbk);
    const p0 = Math.pow(2 / 3, lo);
    if (lo >= 5 && p0 <= 0.12)
      add(
        o.a,
        K('Ни разу вместе'),
        'nv',
        Math.sqrt(-2 * Math.log(p0)),
        K('{{A}} и {{B}} сыграли за одним столом {{n}}. В мафии за эти игры: {{a}} — {{ab}}, {{b}} — {{bb}}, но ни разу вместе.'),
        { A: { b: o.a }, B: { b: o.b }, n: { gam: o.n }, a: { p: o.a }, ab: { raz: o.ab }, b: { p: o.b }, bb: o.bbk },
      );
  });
  tgt.forEach((o) => {
    if (o.n < 5 || o.k < 3) return;
    const zz = z(o.k, o.n, 1 / 7);
    if (zz >= 2.5)
      add(o.d, K('Мишень'), 'dn', zz * 0.95, K('{{A}} доном начинал отстрел с {{B}} в {{k}} из {{n}} игр, где {{b}} был красным.'), {
        A: { b: o.d },
        B: { b: o.v },
        k: o.k,
        n: o.n,
        b: { p: o.v },
      });
  });
  F.sort((a, b) => b.score - a.score);
  const out: Fact[] = [],
    cnt = new Map<PlayerKey, number>();
  for (const f of F) {
    const c = cnt.get(f.k) || 0;
    if (c < 2) {
      out.push(f);
      cnt.set(f.k, c + 1);
    }
  }
  for (const f of F) if (!out.includes(f)) out.push(f);
  return { F, out };
}

/* ---------------- юбилеи ---------------- */

/** Круглые числа — одни и те же для игр за клуб и для игровых вечеров: 10, 20, дальше каждые 50 (50, 100, 150, …).
 *  Порядковые окончания в шаблонах («{{m}}-я», укр. «{{m}}-та»/«{{m}}-ю», «{{m}}-й вечер») верны для чисел,
 *  кратных 10; если добавить сюда число вроде 33, украинское «-та» станет неверным (33-тя). */
export const JUBILEE_FIRST = [10, 20];
export const JUBILEE_STEP = 50;
export const isJubilee = (n: number) => n > 0 && (JUBILEE_FIRST.includes(n) || n % JUBILEE_STEP === 0);
/** Сотни выделяются особо (стоят первыми, карточка ярче). */
export const isBigJubilee = (n: number) => n > 0 && n % 100 === 0;

export interface JubileeFact extends Fact {
  cls: 'jb';
  /** Что за юбилей: вечер, первая же игра сегодня или «может сыграть». */
  kind: 'ev' | 'g1' | 'gm';
  /** Круглое число. */
  m: number;
  big: boolean;
}

export interface JubileeOpts {
  /** Игр за вечер (как в форме прогноза). */
  G: number;
  /** Сколько человек в сегодняшнем составе (с новичками) — при P > 10 каждый играет ≈ G·10/P. */
  P: number;
  /** Сегодня, YYYY-MM-DD: история — игры строго раньше этой даты (если сегодняшние игры уже в базе, они не в счёт). */
  today: string;
}

/** Сегодня по местному времени, YYYY-MM-DD. */
export function localToday(d = new Date()): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/**
 * Юбилеи сегодняшних игроков: N-я игра за клуб и N-й игровой вечер. A — все игры клуба без дублей
 * (selectGames с src 'all', per 'all', а не выборка по фильтрам страницы). Вечер клуба — дата
 * (в данных fiim и imafia в одну дату не играли, после снятия дублей «источник + дата» = дата).
 * Без истории (новичок, игрок без игр) юбилея нет.
 */
export function fcJubilees(A: Game[], keys: (PlayerKey | null)[], { G, P, today }: JubileeOpts): JubileeFact[] {
  const ks = [...new Set(keys.filter((k): k is PlayerKey => k != null))];
  if (!ks.length) return [];
  const set = new Set(ks);
  const games = new Map<PlayerKey, number>(),
    days = new Map<PlayerKey, Set<string>>();
  for (const g of A) {
    if (g.date >= today) continue;
    for (const s of g.seats) {
      if (!set.has(s.k)) continue;
      games.set(s.k, (games.get(s.k) || 0) + 1);
      let d = days.get(s.k);
      if (!d) days.set(s.k, (d = new Set()));
      d.add(g.date);
    }
  }
  // сколько игр сегодня сыграет каждый: все G за одним столом, иначе ≈ G·10/P — «может» до округления вверх
  const mine = P > 10 ? Math.ceil((G * 10) / P) : G;
  const out: JubileeFact[] = [];
  const add = (k: PlayerKey, kind: JubileeFact['kind'], m: number, tpl: string, n: number) =>
    out.push({ k, type: K('Юбилей'), cls: 'jb', score: 0, kind, m, big: isBigJubilee(m), tpl, v: kind === 'gm' ? { A: { b: k }, m, n } : { A: { b: k }, m } });
  for (const k of ks) {
    const n = games.get(k) || 0;
    if (!n) continue;
    const e = days.get(k)!.size + 1;
    if (isJubilee(e)) add(k, 'ev', e, K('Сегодня у {{A}} {{m}}-й игровой вечер в клубе.'), n);
    if (isJubilee(n + 1)) add(k, 'g1', n + 1, K('Первая же сегодняшняя игра {{A}} станет {{m}}-й в клубе.'), n);
    else
      for (let m = n + 2; m <= n + mine; m++)
        if (isJubilee(m)) {
          add(k, 'gm', m, K('Сегодня {{A}} может сыграть {{m}}-ю игру в клубе — пока сыграно {{n}}.'), n);
          break;
        }
  }
  // сотни первыми, потом точные (вечер, первая игра), потом по величине
  const rank = (f: JubileeFact) => (f.big ? 2 : 0) + (f.kind === 'gm' ? 0 : 1);
  out.sort((a, b) => rank(b) - rank(a) || b.m - a.m);
  out.forEach((f, i) => (f.score = out.length - i));
  return out;
}

/** Кусок фразы факта: текст или имя игрока (b — жирным). */
export type Seg = string | { b: boolean; k: PlayerKey };
type Tr = TFunction;

/** Фраза факта кусками: перевод шаблона, склонения, роли; имена — отдельными кусками (не переводятся). */
export function factSegs(f: Fact, t: Tr): Seg[] {
  const names: Seg[] = [];
  const vals: Record<string, string | number> = {};
  for (const [key, v] of Object.entries(f.v)) {
    if (typeof v !== 'object') vals[key] = v;
    else if ('b' in v || 'p' in v) {
      vals[key] = '\u0001' + names.length + '\u0001';
      names.push('b' in v ? { b: true, k: v.b } : { b: false, k: v.p });
    } else if ('raz' in v) vals[key] = t('{{count}} раз', { count: v.raz });
    else if ('gam' in v) vals[key] = t('{{count}} игр', { count: v.gam });
    else vals[key] = t(RI[v.role]);
  }
  return t(f.tpl, vals)
    .split('\u0001')
    .map((s, i) => (i % 2 ? names[+s]! : s))
    .filter((s) => s !== '');
}

/* ---------------- состав за одним столом ---------------- */

export interface LineupRow {
  k: PlayerKey;
  n: number;
  w: number;
  rn: number;
  rw: number;
  bn: number;
  bw: number;
  /** Обычный процент побед игрока (по выборке) или null. */
  avg: number | null;
}
export interface Lineup {
  ks: PlayerKey[];
  /** Сколько сегодняшних игроков минимум было за столом в отобранных играх. */
  L: number;
  NL: number;
  /** [уровень, игр]: «≥L из N». */
  lv: [number, number][];
  GG: Game[];
  red: number;
  cr: number;
  rows: LineupRow[];
  /** Отобранные игры по вечерам (новые сверху): дата, игр, кого из сегодняшних не было за столом. */
  ev: LineupEvening[];
  /** Сегодняшние игроки, которых нет ни в одной отобранной игре. */
  miss: PlayerKey[];
}
export interface LineupEvening {
  date: string;
  n: number;
  /** Кого из сегодняшнего состава не было (в порядке ввода). */
  out: PlayerKey[];
}

/** Игры, где за столом было много сегодняшних игроков; null — известных игроков меньше 4. */
export function fcLineup(A: Game[], keys: (PlayerKey | null)[]): Lineup | null {
  const ks = keys.filter((k): k is PlayerKey => k != null);
  if (ks.length < 4) return null;
  const set = new Set(ks);
  const G = A.filter((g) => g.win).map((g) => ({ g, c: g.seats.filter((s) => set.has(s.k)).length }));
  const lv: [number, number][] = [];
  for (let L = Math.min(10, ks.length); L >= Math.max(4, ks.length - 4); L--) lv.push([L, G.filter((x) => x.c >= L).length]);
  const [L, NL] = lv.find(([, n]) => n >= 6) || lv.at(-1)!;
  const GG = G.filter((x) => x.c >= L).map((x) => x.g);
  const red = GG.filter((g) => g.win === 1).length;
  const cr = A.filter((g) => g.win === 1).length / A.filter((g) => g.win).length;
  const st = fcStats(A);
  const rows = ks
    .map((k): LineupRow => {
      let n = 0,
        w = 0,
        rn = 0,
        rw = 0,
        bn = 0,
        bw = 0;
      for (const g of GG) {
        const s = g.seats.find((x) => x.k === k);
        if (!s) continue;
        const won = team(s.r) === g.win;
        n++;
        if (won) w++;
        if (s.r < 3) {
          rn++;
          if (won) rw++;
        } else {
          bn++;
          if (won) bw++;
        }
      }
      const o = st.P.get(k);
      let an = 0,
        aw = 0;
      if (o)
        for (const r of ROLES4) {
          an += o[r][0]!;
          aw += o[r][1]!;
        }
      return { k, n, w, rn, rw, bn, bw, avg: an ? aw / an : null };
    })
    .filter((r) => r.n)
    .sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n);
  // Вечера: одна дата и тот же набор отсутствующих — одна строка (за вечер состав за столом мог меняться).
  const evm = new Map<string, LineupEvening>();
  for (const g of GG) {
    const here = new Set(g.seats.map((s) => s.k));
    const out = ks.filter((k) => !here.has(k));
    const id = g.date + '|' + out.map(String).join('|');
    const e = evm.get(id);
    if (e) e.n++;
    else evm.set(id, { date: g.date, n: 1, out });
  }
  const ev = [...evm.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.out.length - b.out.length));
  const seen = new Set(rows.map((r) => r.k));
  const miss = ks.filter((k) => !seen.has(k));
  return { ks, L, NL, lv, GG, red, cr, rows, ev, miss };
}

/* ---------------- советы ---------------- */

export interface Rate {
  n: number;
  w: number;
  /** Подтянутый к базе процент. */
  p: number;
  raw: number | null;
}
export interface H2H {
  n: number;
  w: number;
  p: number;
  base: number;
}
export interface TipRow {
  k: PlayerKey;
  g: number;
  B: Rate;
  R: Rate;
  Sh: Rate;
  /** Он чёрный, я красный. */
  hb: H2H;
  /** Он красный, я чёрный. */
  hr: H2H;
  fk: number | null;
  fkN: number;
  sSher: number;
  sCiv: number;
  sBuy: number;
  sShoot: number;
  sDon: number;
}
export interface Tips {
  rows: TipRow[];
  clubB: number;
  clubR: number;
  clubS: number;
  myRA: number;
  myBA: number;
}

/** Советы игроку me против остальных из списка; null — других известных игроков меньше двух. */
export function fcTips(A: Game[], M: MyGame[], keys: (PlayerKey | null)[], me: PlayerKey): Tips | null {
  const { C, P } = fcStats(A);
  const cr = (rs: Role[]) => {
    let n = 0,
      w = 0;
    for (const r of rs) {
      n += C[r][0]!;
      w += C[r][1]!;
    }
    return n ? w / n : 0.5;
  };
  const clubB = cr([3, 4]),
    clubR = cr([1, 2]),
    clubS = cr([2]);
  const pr = (p: PlayerAcc | undefined, rs: Role[], base: number, m: number): Rate => {
    let n = 0,
      w = 0;
    if (p)
      for (const r of rs) {
        n += p[r][0]!;
        w += p[r][1]!;
      }
    return { n, w, p: (w + m * base) / (n + m), raw: n ? w / n : null };
  };
  const myR = M.filter((g) => g.role < 3),
    myB = M.filter((g) => g.role >= 3);
  const myRA = myR.length ? myR.filter((g) => g.won).length / myR.length : 0.5,
    myBA = myB.length ? myB.filter((g) => g.won).length / myB.length : 0.5;
  const h2h = (k: PlayerKey, meRed: boolean): H2H => {
    const a = (meRed ? myR : myB).filter((g) => g.seats.some((s) => s.k === k && (meRed ? s.r >= 3 : s.r < 3)));
    const n = a.length,
      w = a.filter((g) => g.won).length;
    const base = meRed ? myRA : myBA;
    return { n, w, p: (w + 15 * base) / (n + 15), base };
  };
  const others = keys.filter((k): k is PlayerKey => k !== me && k != null);
  if (others.length < 2) return null;
  const rows = others.map((k): TipRow => {
    const p = P.get(k);
    const B = pr(p, [3, 4], clubB, 10),
      R = pr(p, [1, 2], clubR, 15),
      Sh = pr(p, [2], clubS, 6);
    const hb = h2h(k, true),
      hr = h2h(k, false);
    let fkN = 0,
      fkK = 0;
    for (const g of A) {
      const s = g.seats.find((x) => x.k === k);
      if (s && s.r < 3) {
        fkN++;
        if (s.fk) fkK++;
      }
    }
    return {
      k,
      g: p ? p.g : 0,
      B,
      R,
      Sh,
      hb,
      hr,
      fk: fkN ? fkK / fkN : null,
      fkN,
      sSher: (B.p - clubB) / 0.05 + (0.4 * (hb.base - hb.p)) / 0.08,
      sCiv: (hb.base - hb.p) / 0.06 + (0.3 * (B.p - clubB)) / 0.05,
      sBuy: (hr.p - hr.base) / 0.06 - (0.3 * (R.p - clubR)) / 0.05,
      sShoot: (R.p - clubR) / 0.05 + (hr.base - hr.p) / 0.08 + (Sh.p - clubS) / 0.15,
      sDon: (Sh.p - clubS) / 0.08 + (R.p - clubR) / 0.1,
    };
  });
  return { rows, clubB, clubR, clubS, myRA, myBA };
}

/** Три лучших по оценке f. */
export const tipTop = (rows: TipRow[], f: 'sSher' | 'sCiv' | 'sBuy' | 'sShoot' | 'sDon'): TipRow[] => [...rows].sort((a, b) => b[f] - a[f]).slice(0, 3);
