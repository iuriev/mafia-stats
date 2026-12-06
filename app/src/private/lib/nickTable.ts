// Таблица «Ники imafia ↔ fiim» (перенос nicks/NSK/nsortFn/nth из site/private.js): строки, фильтр, сортировка.
import { mapNick, method, name } from '../../lib/players';
import type { NickCtx, NickMethod } from '../../lib/types';

export interface NickRow {
  /** Ник на fiim. */
  n: string;
  /** Игр на fiim. */
  g: number;
  first: string;
  last: string;
  /** Связанный uid imafia или null. */
  u: number | null;
  m: NickMethod;
  /** Последняя игра: на imafia (для связанного) или на fiim — что позже. */
  lg: string;
}

const rowsCache = new WeakMap<NickCtx, NickRow[]>();
/** Все ники fiim со связью и периодами; кэш на контекст (версию правок). */
export function nickRows(c: NickCtx): NickRow[] {
  const hit = rowsCache.get(c);
  if (hit) return hit;
  const LI: Record<number, string> = {};
  for (const g of c.D.G) if (g[1] === 'i') for (const s of g[6]) if (s[0] > 0 && !(LI[s[0]]! >= g[4])) LI[s[0]] = g[4];
  const rows = c.D.FN.map((n): NickRow => {
    const st = c.D.FS[n] || [0, '', ''];
    const u = mapNick(c, n);
    const li = (u != null && LI[u]) || '';
    return { n, g: st[0], first: st[1], last: st[2], u, m: method(c, n), lg: li > st[2] ? li : st[2] };
  });
  rowsCache.set(c, rows);
  return rows;
}

export type NickFilter = 'check' | 'all' | 'linked' | 'none' | (string & {});
type Get = (c: NickCtx, r: NickRow) => string | number | null;
/** Колонки сортировки (S.nsk). */
export const NSK: Record<string, Get> = {
  n: (_, r) => r.n.toLowerCase(),
  g: (_, r) => r.g,
  p: (_, r) => r.first,
  lg: (_, r) => r.lg,
  u: (c, r) => (r.u != null ? name(c.D, r.u).toLowerCase() : null),
  m: (_, r) => ['manual', 'exact', 'nick', 'likely', 'none'].indexOf(r.m),
};

/** Текущая сортировка: колонка и направление (1 — по возрастанию). По умолчанию — игр по убыванию. */
export function nickSort(nsk?: string, nsd?: number): { k: string; d: number } {
  const known = !!nsk && !!NSK[nsk];
  return { k: nsk || 'g', d: known ? nsd || 1 : -1 };
}

/** Клик по заголовку колонки k: новые S.nsk и S.nsd (как обработчик data-nsk). */
export function nextSort(nsk: string | undefined, nsd: number | undefined, k: string): { nsk: string; nsd: number } {
  if ((nsk || 'g') === k) return { nsk: k, nsd: -(nsk ? nsd || 1 : -1) };
  return { nsk: k, nsd: ['n', 'u', 'm'].includes(k) ? 1 : -1 };
}

const blank = (x: unknown) => x == null || x === '';

/** Строки таблицы по фильтру nf, поиску nq и сортировке (nsortFn). */
export function nickFilter(c: NickCtx, rows: NickRow[], nf: NickFilter, nq: string, nsk?: string, nsd?: number): NickRow[] {
  const q = nq.toLowerCase();
  const f = NSK[nsk ?? ''] || NSK.g!;
  const d = nsk && NSK[nsk] ? nsd || 1 : -1;
  return rows
    .filter(
      (r) =>
        (!q || r.n.toLowerCase().includes(q) || (r.u != null && name(c.D, r.u).toLowerCase().includes(q))) &&
        (nf === 'all' || (nf === 'check' && (r.m === 'likely' || r.m === 'manual')) || (nf === 'linked' && r.u != null) || (nf === 'none' && r.u == null)),
    )
    .sort((a, b) => {
      const x = f(c, a),
        y = f(c, b);
      if (blank(x)) return blank(y) ? b.g - a.g : 1;
      if (blank(y)) return -1;
      return (x! < y! ? -1 : x! > y! ? 1 : 0) * d || b.g - a.g;
    });
}

/** Плитки сверху: связано ников, найдено игроков, только на fiim, мест связано / всего. */
export function nickKpis(rows: NickRow[]): { linked: number; linkedU: number; unl: number; seats: number; seatsAll: number } {
  const linked = rows.filter((r) => r.u != null);
  return {
    linked: linked.length,
    linkedU: new Set(linked.map((r) => r.u)).size,
    unl: rows.length - linked.length,
    seats: linked.reduce((a, r) => a + r.g, 0),
    seatsAll: rows.reduce((a, r) => a + r.g, 0),
  };
}
