// Выборка игр по фильтрам (старый data() из site/index.html): A — игры клуба, M — игры игрока.
import { team } from './format';
import { emoOnlyGuests, isGuest, makeKey } from './players';
import { type Game, type MyGame, type NickCtx, type PlayerKey, type RawData, type RawGame, type Selection, type Src, type SrcFilter, SRCS } from './types';

export interface Filters {
  src: SrcFilter;
  per: string;
}

/** Границы периода [lo, hi] по дате последней игры (как в старом коде: d90/d365 — от последней игры). */
export function periodRange(D: Pick<RawData, 'G'>, per: string): [string, string] {
  const last = D.G.reduce((m, g) => (g[4] > m ? g[4] : m), '');
  const minus = (days: number) => {
    const d = new Date(last);
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  };
  const yr = /^\d{4}$/.test(per);
  const lo = per === 'd90' ? minus(90) : per === 'd365' ? minus(365) : yr ? per + '-01-01' : '';
  const hi = yr ? per + '-12-31' : '9999';
  return [lo, hi];
}

/** Набор источников фильтра: 'all' (и пустой или битый) — все. */
export function srcSet(src: SrcFilter): Set<Src> {
  const s = new Set(SRCS.filter((x) => src !== 'all' && src.includes(x)));
  return s.size ? s : new Set(SRCS);
}

/** Значение фильтра для набора источников: все — 'all', иначе буквы в порядке SRCS. */
export function srcValue(s: Iterable<Src>): SrcFilter {
  const set = new Set(s);
  const v = SRCS.filter((x) => set.has(x)).join('');
  return !v || v.length === SRCS.length ? 'all' : v;
}

/** Игра проходит фильтр источников: её источник выбран; дубль fiim не считается, если выбран и imafia. */
export function srcPass(set: Set<Src>, g: RawGame): boolean {
  return set.has(g[1]) && !(g[1] === 'f' && g[7] && set.has('i'));
}

const MAX = 12;
const caches = new WeakMap<RawData, WeakMap<(p: number) => PlayerKey, Map<string, Selection>>>();

/** Игры по фильтрам; keyFn — makeKey(контекст ников). Мемоизировано по (D, keyFn, src, per, me). */
export function selectGames(D: RawData, keyFn: (p: number) => PlayerKey, f: Filters, me: PlayerKey): Selection {
  let byKey = caches.get(D);
  if (!byKey) caches.set(D, (byKey = new WeakMap()));
  let c = byKey.get(keyFn);
  if (!c) byKey.set(keyFn, (c = new Map()));
  const ck = f.src + '|' + f.per + '|' + typeof me + ':' + me;
  const hit = c.get(ck);
  if (hit) return hit;

  const [lo, hi] = periodRange(D, f.per);
  const set = srcSet(f.src);
  const A: Game[] = D.G.filter((g) => srcPass(set, g) && g[4] >= lo && g[4] <= hi && !emoOnlyGuests(g, keyFn)).map((g) => ({
    id: g[0],
    src: g[1],
    kind: g[2],
    no: g[3],
    date: g[4],
    win: g[5],
    seats: g[6].map((s) => ({ k: keyFn(s[0]), r: s[1], pts: s[2], ex: s[3] || 0, fk: s[4], bm: s[5] })),
  }));
  const M: MyGame[] = [];
  for (const g of A) {
    const mi = g.seats.findIndex((s) => s.k === me);
    if (mi < 0) continue;
    const m = g.seats[mi]!;
    M.push({ ...g, mi, role: m.r, won: team(m.r) === g.win, ex: m.ex, fk: m.fk, bm: m.bm });
  }
  const r = { A, M };
  c.set(ck, r);
  if (c.size > MAX) c.delete(c.keys().next().value as string);
  return r;
}

const rosters = new WeakMap<NickCtx, Map<string, [PlayerKey, number][]>>();
/** Игроки с числом игр в выборке по фильтрам (без гостей emotion), по убыванию игр; кэш на контекст ников. */
export function rosterBy(c: NickCtx, f: Filters): [PlayerKey, number][] {
  let m = rosters.get(c);
  if (!m) rosters.set(c, (m = new Map()));
  const ck = f.src + '|' + f.per;
  const hit = m.get(ck);
  if (hit) return hit;
  const cnt = new Map<PlayerKey, number>();
  for (const g of selectGames(c.D, makeKey(c), f, c.D.ME).A) for (const s of g.seats) if (!isGuest(s.k)) cnt.set(s.k, (cnt.get(s.k) || 0) + 1);
  const r = [...cnt].sort((a, b) => b[1] - a[1]);
  m.set(ck, r);
  return r;
}
