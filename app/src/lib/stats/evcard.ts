// «Карточка вечера»: итоги одного вечера imafia — места по сумме баллов imafia (основные + дополнительные), MVP (1-е место)
// и интересные факты (рекорд клуба «идеальных вечеров», серия побед за вечер, идеальный вечер, юбилейная игра, больше всего дополнительных баллов за игру).
// Считается и в интерфейсе (#evening.<дата>), и при сборке картинок (scripts/og-evening.mjs).
import { team } from '../format';
import type { Game, PlayerKey } from '../types';
import { REC_LABEL, recValue, type Tr } from './rec-labels';
import { allStats, chrono, clubRecords, PERFECT_MIN, type RecKey } from './records';

export interface EvRow {
  k: PlayerKey;
  /** Место: равные баллы, победы и игры — одно место (1, 1, 3). */
  place: number;
  /** Сумма баллов imafia за вечер (основные + дополнительные). */
  pts: number;
  games: number;
  wins: number;
  /** Дополнительные баллы imafia за вечер. */
  ex: number;
  /** По ролям (индекс — роль − 1: мирный, шериф, мафия, дон): [побед, игр]. */
  roles: [number, number][];
}

export type EvFact =
  | { t: 'club'; rec: RecKey; k: PlayerKey; v: number }
  | { t: 'streak'; k: PlayerKey; v: number }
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

/** Серия побед подряд внутри вечера попадает в факты от такой длины. */
export const STREAK_MIN = 4;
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
      if (!r) acc.set(s.k, (r = { k: s.k, place: 0, pts: 0, games: 0, wins: 0, ex: 0, roles: Array.from({ length: 4 }, (): [number, number] => [0, 0]) }));
      r.pts += (s.pts ?? 0) + s.ex;
      r.ex += s.ex;
      r.games++;
      const won = +(team(s.r) === g.win);
      r.wins += won;
      const rr = r.roles[s.r - 1]!;
      rr[0] += won;
      rr[1]++;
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

/** Факты вечера по важности: рекорд клуба «идеальных вечеров», серии побед внутри вечера, идеальные вечера, юбилеи, больше всего дополнительных баллов за игру. */
export function eveningFacts(A: Game[], date: string): EvFact[] {
  const G = chrono(A);
  const before = G.filter((g) => g.date < date);
  const through = G.filter((g) => g.date <= date);
  const ev = through.filter((g) => g.date === date && g.src === 'i');
  if (!ev.length) return [];
  const players = new Set(ev.flatMap((g) => g.seats.map((s) => s.k)));
  const out: EvFact[] = [];

  // рекорд клуба — только «идеальные вечера» (заработан этим вечером); серии, тянущиеся через вечера, сюда не идут
  const cb = new Map(clubRecords(before).map((r) => [r.k, r.v]));
  for (const r of clubRecords(through)) {
    if (r.k === 'perfect' && r.date === date && r.v > (cb.get(r.k) ?? 0) && players.has(r.who)) out.push({ t: 'club', rec: r.k, k: r.who, v: r.v });
  }

  const sb = allStats(before);
  const st = allStats(through);
  const rows = standings(ev);
  const perfect = new Set(rows.filter((r) => r.games >= PERFECT_MIN && r.wins === r.games).map((r) => r.k));
  // серия побед подряд внутри вечера (идеальный вечер — отдельный факт)
  const byNo = [...ev].sort((a, b) => num(a.no) - num(b.no));
  const streaks: EvFact[] = [];
  for (const k of players) {
    if (perfect.has(k)) continue;
    let cur = 0;
    let max = 0;
    for (const g of byNo) {
      const s = g.seats.find((x) => x.k === k);
      if (!s) continue;
      cur = team(s.r) === g.win ? cur + 1 : 0;
      max = Math.max(max, cur);
    }
    if (max >= STREAK_MIN) streaks.push({ t: 'streak', k, v: max });
  }
  out.push(...streaks.sort((a, b) => b.v - a.v));

  for (const r of rows) {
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
    case 'streak':
      return { label: t('Серия побед за вечер'), who, value: t('{{count}} побед подряд', { count: f.v }) };
    case 'perfect':
      return { label: t('Идеальный вечер'), who, value: t('{{n}} из {{n}} побед', { n: f.v }) };
    case 'jubilee':
      return { label: t('Юбилейная игра'), who, value: t('{{n}}-я игра в клубе', { n: f.v }) };
    case 'ex':
      return { label: t('Больше всего дополнительных баллов за игру'), who, value: t('+{{v}} в игре №{{no}}', { v: f.v, no: f.no }) };
  }
}
