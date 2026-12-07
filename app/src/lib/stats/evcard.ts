// «Карточка вечера»: итоги одного вечера imafia — места по сумме баллов imafia (основные + доп), MVP (1-е место)
// и интересные факты (рекорд клуба, личный рекорд, идеальный вечер, юбилейная игра, лучший доп).
// Считается и в интерфейсе (#evening.<дата>), и при сборке картинок (scripts/og-evening.mjs).
import { team } from '../format';
import type { Game, PlayerKey } from '../types';
import { REC_LABEL, recValue, type Tr } from './rec-labels';
import { allStats, chrono, clubRecords, PERFECT_MIN, type RecKey } from './records';

export interface EvRow {
  k: PlayerKey;
  /** Место: равные баллы, победы и игры — одно место (1, 1, 3). */
  place: number;
  /** Сумма баллов imafia за вечер (основные + доп). */
  pts: number;
  games: number;
  wins: number;
  ex: number;
}

export type EvFact =
  | { t: 'club' | 'personal'; rec: RecKey; k: PlayerKey; v: number }
  | { t: 'perfect'; k: PlayerKey; v: number }
  | { t: 'jubilee'; k: PlayerKey; v: number }
  | { t: 'ex'; k: PlayerKey; v: number; no: string };

export interface Evening {
  date: string;
  /** Игры вечера по номеру. */
  games: Game[];
  city: number;
  maf: number;
  rows: EvRow[];
  facts: EvFact[];
  prev: string | null;
  next: string | null;
}

/** Личный рекорд серии побед попадает в факты от такой длины. */
export const STREAK_MIN = 5;
/** Юбилей — каждая сотая игра игрока. */
export const JUBILEE = 100;

const r2 = (x: number) => Math.round(x * 100) / 100;
const num = (no: string) => parseFloat(no) || 0;

/** Даты вечеров imafia по возрастанию. */
export function eveningDates(A: Game[]): string[] {
  return [...new Set(A.filter((g) => g.src === 'i').map((g) => g.date))].sort();
}

/** Места вечера: баллы ↓, победы ↓, игр ↑. */
export function standings(games: Game[]): EvRow[] {
  const acc = new Map<PlayerKey, EvRow>();
  for (const g of games) {
    for (const s of g.seats) {
      let r = acc.get(s.k);
      if (!r) acc.set(s.k, (r = { k: s.k, place: 0, pts: 0, games: 0, wins: 0, ex: 0 }));
      r.pts += (s.pts ?? 0) + s.ex;
      r.ex += s.ex;
      r.games++;
      r.wins += +(team(s.r) === g.win);
    }
  }
  const rows = [...acc.values()].map((r) => ({ ...r, pts: r2(r.pts), ex: r2(r.ex) }));
  const cmp = (a: EvRow, b: EvRow) => b.pts - a.pts || b.wins - a.wins || a.games - b.games;
  rows.sort(cmp);
  rows.forEach((r, i) => {
    const p = rows[i - 1];
    r.place = p && cmp(p, r) === 0 ? p.place : i + 1;
  });
  return rows;
}

/** Факты вечера по важности: рекорды клуба, личные рекорды серии побед, идеальные вечера, юбилеи, лучший доп. */
export function eveningFacts(A: Game[], date: string): EvFact[] {
  const G = chrono(A);
  const before = G.filter((g) => g.date < date);
  const through = G.filter((g) => g.date <= date);
  const ev = through.filter((g) => g.date === date && g.src === 'i');
  if (!ev.length) return [];
  const players = new Set(ev.flatMap((g) => g.seats.map((s) => s.k)));
  const out: EvFact[] = [];

  const cb = new Map(clubRecords(before).map((r) => [r.k, r.v]));
  for (const r of clubRecords(through)) {
    if (r.date === date && r.v > (cb.get(r.k) ?? 0) && players.has(r.who)) out.push({ t: 'club', rec: r.k, k: r.who, v: r.v });
  }

  const sb = allStats(before);
  const st = allStats(through);
  const personal: EvFact[] = [];
  for (const k of players) {
    const w = st.get(k)?.recs.winStreak;
    if (!w || w.date !== date || w.v < STREAK_MIN || w.v <= (sb.get(k)?.recs.winStreak?.v ?? 0)) continue;
    if (out.some((f) => f.t === 'club' && f.rec === 'winStreak' && f.k === k)) continue;
    personal.push({ t: 'personal', rec: 'winStreak', k, v: w.v });
  }
  out.push(...personal.sort((a, b) => b.v - a.v));

  for (const r of standings(ev)) {
    if (r.games >= PERFECT_MIN && r.wins === r.games) out.push({ t: 'perfect', k: r.k, v: r.games });
  }

  for (const k of players) {
    const n0 = sb.get(k)?.n ?? 0;
    const n1 = st.get(k)?.n ?? 0;
    const j = Math.floor(n1 / JUBILEE) * JUBILEE;
    if (j > 0 && j > n0) out.push({ t: 'jubilee', k, v: j });
  }

  let best: EvFact | null = null;
  for (const g of [...ev].sort((a, b) => num(a.no) - num(b.no))) {
    for (const s of g.seats) if (s.ex > 0 && (!best || s.ex > best.v)) best = { t: 'ex', k: s.k, v: s.ex, no: g.no };
  }
  if (best) out.push(best);
  return out;
}

/** Вечер imafia по дате или null. A — все игры клуба (обе базы без дублей): факты смотрят на всю историю. */
export function evening(A: Game[], date: string): Evening | null {
  const games = A.filter((g) => g.src === 'i' && g.date === date).sort((a, b) => num(a.no) - num(b.no));
  if (!games.length) return null;
  const ds = eveningDates(A);
  const i = ds.indexOf(date);
  return {
    date,
    games,
    city: games.filter((g) => g.win === 1).length,
    maf: games.filter((g) => g.win === 2).length,
    rows: standings(games),
    facts: eveningFacts(A, date),
    prev: ds[i - 1] ?? null,
    next: ds[i + 1] ?? null,
  };
}

/** Факт словами: подпись, игрок, значение (ники не переводятся — их даёт nm). */
export function factText(f: EvFact, t: Tr, nm: (k: PlayerKey) => string): { label: string; who: string; value: string } {
  const who = nm(f.k);
  switch (f.t) {
    case 'club':
      return { label: `${t('Рекорд клуба')}: ${t(REC_LABEL[f.rec]).toLowerCase()}`, who, value: recValue(t, f.rec, f.v) };
    case 'personal':
      return { label: `${t('Личный рекорд')}: ${t(REC_LABEL[f.rec]).toLowerCase()}`, who, value: recValue(t, f.rec, f.v) };
    case 'perfect':
      return { label: t('Идеальный вечер'), who, value: t('{{n}} из {{n}} побед', { n: f.v }) };
    case 'jubilee':
      return { label: t('Юбилейная игра'), who, value: t('{{n}}-я игра в клубе', { n: f.v }) };
    case 'ex':
      return { label: t('Лучший доп вечера'), who, value: t('+{{v}} в игре №{{no}}', { v: f.v, no: f.no }) };
  }
}
