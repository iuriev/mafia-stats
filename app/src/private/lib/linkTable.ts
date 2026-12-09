// Таблица «Ники»: основа — игрок imafia; к нему привязываются ники fiim и игроки emotion.
// Для каждого игрока и сайта: связанные ники и предложение — самый похожий ник, ещё ни с кем не связанный.
// Предложение на статистику не влияет, пока владелец его не подтвердит.
// Правки (OV): ник fiim → uid, `e:<profile_id>` → uid; null — отвязать автоматическую связь.
import { fcClean, lev, normNick } from '../../lib/nick';
import { mapEmo, mapNick, method, methodEmo } from '../../lib/players';
import type { NickCtx, NickMethod, NickOverrides } from '../../lib/types';

/** Сайт, ники которого привязываются: fiim или emotion. */
export type LinkSrc = 'f' | 'e';
export const LINK_SRCS: readonly LinkSrc[] = ['f', 'e'];

export interface Alt {
  /** Ключ правки: ник fiim или `e:<profile_id>`. */
  key: string;
  /** Ник на сайте. */
  n: string;
  /** Игр на сайте. */
  g: number;
}
type AltP = Alt & { p: Prep };
export interface Cand extends Alt {
  /** Похожесть: 1.01 — совпадает, 0.97 — то же латиницей, ниже — похож. */
  sc: number;
}
export interface Side {
  /** Связанные ники (обычно один). */
  linked: (Alt & { m: NickMethod })[];
  /** Предложение — только если связи нет. */
  sug: Cand | null;
  /** Похожие ники для выпадающего списка, по убыванию похожести. */
  cands: Cand[];
  /** Способ первой связи; 'likely' у предложения; иначе 'none'. */
  m: NickMethod;
}
export interface LinkRow {
  u: number;
  /** Ник imafia. */
  n: string;
  /** Игр на imafia. */
  g: number;
  /** Последняя игра на imafia. */
  lg: string;
  f: Side;
  e: Side;
}

/** Порог похожести, с которого ник предлагается. */
export const SUGGEST = 0.75;
const CANDS = 8;

/** Ник без приписок города и клуба: «Білка VN», «Bloom_vn», «Тато (Вінниця)» → «Білка», «Bloom», «Тато». */
export function cleanNick(s: string): string {
  return (
    fcClean(s)
      .replace(/[\s_.-]*\(?vn\)?$/i, '')
      .trim() || s.trim()
  );
}

/** Ник для сравнения: без приписок, в нижнем регистре и латиницей (normNick). */
interface Prep {
  low: string;
  nn: string;
}
const prep = (s: string): Prep => {
  const c = cleanNick(s);
  return { low: c.toLowerCase(), nn: normNick(c) };
};

/** Похожесть двух ников (как поиск игрока по нику). */
export function nickSim(a: string, b: string): number {
  return simPrep(prep(a), prep(b));
}

function simPrep(p: Prep, q: Prep): number {
  if (p.low === q.low) return 1.01;
  const x = p.nn,
    y = q.nn;
  if (!x || !y) return 0;
  if (x === y) return 0.97;
  const mn = Math.min(x.length, y.length),
    mx = Math.max(x.length, y.length);
  let sc = 1 - lev(x, y) / mx;
  if (mn >= 4 && mn / mx >= 0.5 && (x.includes(y) || y.includes(x))) sc = Math.max(sc, 0.78 + (0.15 * mn) / mx);
  return sc;
}

interface SrcApi {
  /** Все ники сайта по алфавиту. */
  alts: AltP[];
  /** Связь ника (с правками) и её способ. */
  map: (key: string) => number | null;
  meth: (key: string) => NickMethod;
  /** Автоматическая связь (без правок). */
  auto: (key: string) => number | null;
}

const apis = new WeakMap<NickCtx, Record<LinkSrc, SrcApi>>();
/** Ники fiim и emotion с числом игр, связями и автоматическими связями; кэш на контекст. */
export function srcApis(c: NickCtx): Record<LinkSrc, SrcApi> {
  const hit = apis.get(c);
  if (hit) return hit;
  const { D } = c;
  const byName = (a: Alt, b: Alt) => a.n.localeCompare(b.n) || b.g - a.g;
  const r: Record<LinkSrc, SrcApi> = {
    f: {
      alts: D.FN.map((n) => ({ key: n, n, g: D.FS[n]?.[0] ?? 0, p: prep(n) })).sort(byName),
      map: (k) => mapNick(c, k),
      meth: (k) => method(c, k),
      auto: (k) => D.FM[k]?.[0] ?? null,
    },
    e: {
      alts: Object.entries(D.EP || {})
        .filter(([, n]) => n)
        .map(([pid, n]) => ({ key: 'e:' + pid, n, g: D.ES?.[pid]?.[0] ?? 0, p: prep(n) }))
        .sort(byName),
      map: (k) => mapEmo(c, k.slice(2)),
      meth: (k) => methodEmo(c, k.slice(2)),
      auto: (k) => D.EM?.[k.slice(2)]?.[0] ?? null,
    },
  };
  apis.set(c, r);
  return r;
}

const cache = new WeakMap<NickCtx, LinkRow[]>();
/** Строки: игроки imafia по убыванию игр на imafia; кэш на контекст (версию правок). */
export function linkRows(c: NickCtx): LinkRow[] {
  const hit = cache.get(c);
  if (hit) return hit;
  const { D } = c;
  const cnt = new Map<number, number>();
  const last = new Map<number, string>();
  for (const g of D.G) {
    if (g[1] !== 'i') continue;
    for (const s of g[6]) {
      if (!(s[0] > 0)) continue;
      cnt.set(s[0], (cnt.get(s[0]) || 0) + 1);
      if (!((last.get(s[0]) ?? '') >= g[4])) last.set(s[0], g[4]);
    }
  }
  const api = srcApis(c);
  const linkOf = { f: new Map<string, number | null>(), e: new Map<string, number | null>() };
  for (const s of LINK_SRCS) for (const a of api[s].alts) linkOf[s].set(a.key, api[s].map(a.key));
  const strip = ({ key, n, g }: AltP): Alt => ({ key, n, g });
  const side = (s: LinkSrc, u: number, names: string[]): Side => {
    const ps = names.map(prep);
    const linked = api[s].alts.filter((a) => linkOf[s].get(a.key) === u).map((a) => ({ ...strip(a), m: api[s].meth(a.key) }));
    const cands = api[s].alts
      .map((a) => ({ ...strip(a), sc: Math.max(...ps.map((x) => simPrep(x, a.p))) }))
      .filter((a) => a.sc >= 0.5)
      .sort((a, b) => b.sc - a.sc || b.g - a.g)
      .slice(0, CANDS);
    const sug = linked.length ? null : (cands.find((a) => linkOf[s].get(a.key) == null && a.sc >= SUGGEST) ?? null);
    return { linked, sug, cands, m: linked[0]?.m ?? (sug ? 'likely' : 'none') };
  };
  const rows = Object.keys(D.PL)
    .map(Number)
    .filter((u) => cnt.has(u))
    .sort((a, b) => cnt.get(b)! - cnt.get(a)! || D.PL[a]!.localeCompare(D.PL[b]!))
    .map((u): LinkRow => {
      const f = side('f', u, [D.PL[u]!]);
      // для emotion ник ищется и по связанным никам fiim (Пані Лейла ↔ Лейла)
      const e = side('e', u, [D.PL[u]!, ...f.linked.map((l) => l.n)]);
      return { u, n: D.PL[u]!, g: cnt.get(u)!, lg: last.get(u) ?? '', f, e };
    });
  cache.set(c, rows);
  return rows;
}

export type LinkFilter = 'check' | 'all' | 'linked' | 'none' | (string & {});
const sides = (r: LinkRow) => [r.f, r.e];
/** Строки по фильтру и поиску (ник imafia, связанные и предложенные ники). «Проверить» — есть предложение или связь
 *  «вероятно»; «Связанные» — связаны с обоими сайтами; «Не связанные» — нет связи хотя бы с одним. */
export function linkFilter(rows: LinkRow[], nf: LinkFilter, nq: string): LinkRow[] {
  const q = nq.toLowerCase().trim();
  const has = (r: LinkRow) =>
    r.n.toLowerCase().includes(q) || sides(r).some((s) => s.linked.some((l) => l.n.toLowerCase().includes(q)) || !!s.sug?.n.toLowerCase().includes(q));
  return rows.filter(
    (r) =>
      (!q || has(r)) &&
      (nf === 'all' ||
        (nf === 'check' && sides(r).some((s) => s.m === 'likely')) ||
        (nf === 'linked' && sides(r).every((s) => s.linked.length)) ||
        (nf === 'none' && sides(r).some((s) => !s.linked.length))),
  );
}

/** Плитки: игроков imafia, связано с fiim, связано с emotion, предложений проверить. */
export function linkKpis(rows: LinkRow[]): { all: number; f: number; e: number; check: number } {
  return {
    all: rows.length,
    f: rows.filter((r) => r.f.linked.length).length,
    e: rows.filter((r) => r.e.linked.length).length,
    check: rows.filter((r) => sides(r).some((s) => s.m === 'likely')).length,
  };
}

/** Новые правки: игроку u на сайте s — ник key ('' — никого). Прежние связи u на этом сайте снимаются;
 *  связь, совпавшая с автоматической, хранится без правки. */
export function linkChoose(c: NickCtx, OV: NickOverrides, r: LinkRow, s: LinkSrc, key: string): NickOverrides {
  const { auto } = srcApis(c)[s];
  const next = { ...OV };
  for (const l of r[s].linked) {
    if (auto(l.key) === r.u) next[l.key] = null;
    else delete next[l.key];
  }
  if (key) {
    if (auto(key) === r.u) delete next[key];
    else next[key] = r.u;
  }
  return next;
}

/** Ключи правок игрока u на сайте s: связь с ним или отвязка его автоматической связи. */
export function ownKeys(c: NickCtx, OV: NickOverrides, r: LinkRow, s: LinkSrc): string[] {
  const { alts, auto } = srcApis(c)[s];
  const keys = new Set(alts.map((a) => a.key));
  return Object.keys(OV).filter((k) => keys.has(k) && (OV[k] === r.u || (OV[k] == null && auto(k) === r.u)));
}
