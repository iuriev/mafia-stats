// «Карточка вечера»: итоги одного стола вечера imafia (по средам играют два стола по 10 человек — у каждого своя карточка) — места по сумме баллов imafia (основные + дополнительные), MVP (1-е место)
// и интересные факты (рекорд клуба «идеальных вечеров», серия побед за вечер, идеальный вечер, юбилейная игра).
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
  | { t: 'jubilee'; k: PlayerKey; v: number };

export interface Evening {
  /** Адрес карточки: <дата> (один стол) или <дата>-<стол>. */
  id: string;
  date: string;
  /** Номер стола (1, 2…) или 0, если стол за вечер один. */
  table: number;
  /** Адреса карточек всех столов этого вечера (по порядку). */
  tables: string[];
  /** Игры стола по номеру. */
  games: Game[];
  city: number;
  maf: number;
  rows: EvRow[];
  facts: EvFact[];
  /** Соседние вечера (даты; стол по ссылке выберется сам). */
  prev: string | null;
  next: string | null;
}

/** Серия побед подряд внутри вечера попадает в факты от такой длины. */
export const STREAK_MIN = 4;
/** Юбилей — каждая сотая игра игрока. */
export const JUBILEE = 100;

const r2 = (x: number) => Math.round(x * 100) / 100;
const num = (no: string) => parseFloat(no) || 0;

/** Стол — игры, в которых с первой игрой стола совпадает не меньше стольких игроков (замены не разрывают стол). */
export const SAME_TABLE = 6;
/** Делить вечер на столы, только если за каждым столом сыграно не меньше стольких игр:
 *  иначе это вечер с пересадкой (составы перемешиваются каждую игру) — одна общая карточка. */
export const TABLE_MIN = 3;

/** Даты вечеров imafia по возрастанию. */
export function eveningDates(A: Game[]): string[] {
  return [...new Set(A.filter((g) => g.src === 'i').map((g) => g.date))].sort();
}

/** Игры одного вечера → столы (по номеру первой игры). Сравнение — с составом первой игры стола, не цепочкой. */
export function splitTables(games: Game[]): Game[][] {
  const byNo = [...games].sort((a, b) => num(a.no) - num(b.no));
  const groups: { anchor: Set<PlayerKey>; games: Game[] }[] = [];
  for (const g of byNo) {
    let best: (typeof groups)[number] | undefined;
    let bo = 0;
    for (const t of groups) {
      const o = g.seats.filter((s) => t.anchor.has(s.k)).length;
      if (o > bo) [best, bo] = [t, o];
    }
    if (best && bo >= SAME_TABLE) best.games.push(g);
    else groups.push({ anchor: new Set(g.seats.map((s) => s.k)), games: [g] });
  }
  if (groups.length < 2 || groups.some((t) => t.games.length < TABLE_MIN)) return [byNo];
  return groups.map((t) => t.games);
}

/** Игры imafia одной даты. */
const dayGames = (A: Game[], date: string) => A.filter((g) => g.src === 'i' && g.date === date);

/** Адреса карточек одной даты: <дата> или <дата>-1, <дата>-2… */
const dayIds = (A: Game[], date: string) => {
  const n = splitTables(dayGames(A, date)).length;
  return n < 2 ? [date] : Array.from({ length: n }, (_, i) => `${date}-${i + 1}`);
};

/** Адреса всех карточек по порядку: вечера по дате, внутри — столы. */
export function eveningIds(A: Game[]): string[] {
  return eveningDates(A).flatMap((d) => dayIds(A, d));
}

/** Адрес карточки → дата и стол (0 — не указан). */
export function parseEvId(id: string): { date: string; table: number } {
  const m = id.match(/^(\d{4}-\d{2}-\d{2})(?:-(\d+))?$/);
  return { date: m?.[1] ?? '', table: m?.[2] ? +m[2] : 0 };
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

/** Факты стола по важности: рекорд клуба «идеальных вечеров», серии побед внутри вечера, идеальные вечера, юбилеи.
 *  ev — игры стола (по умолчанию — все игры imafia этой даты); история для рекордов и юбилеев — весь клуб. */
export function eveningFacts(A: Game[], date: string, ev: Game[] = dayGames(A, date)): EvFact[] {
  const G = chrono(A);
  const before = G.filter((g) => g.date < date);
  const through = G.filter((g) => g.date <= date);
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

  return out;
}

/** Карточка по адресу (<дата> или <дата>-<стол>) или null. A — все игры клуба (обе базы без дублей): факты смотрят
 *  на всю историю. Голая дата вечера с несколькими столами — стол, за которым сидел игрок me (иначе первый). */
export function evening(A: Game[], id: string, me?: PlayerKey): Evening | null {
  const { date, table } = parseEvId(id);
  const day = dayGames(A, date);
  if (!day.length) return null;
  const split = splitTables(day);
  const tables = dayIds(A, date);
  let i = 0;
  if (split.length > 1) {
    if (table) i = table - 1;
    else if (me !== undefined)
      i = Math.max(
        0,
        split.findIndex((t) => t.some((g) => g.seats.some((s) => s.k === me))),
      );
  } else if (table) return null;
  const games = split[i];
  if (!games) return null;
  const ds = eveningDates(A);
  const j = ds.indexOf(date);
  return {
    id: tables[i]!,
    date,
    table: split.length > 1 ? i + 1 : 0,
    tables,
    games,
    city: games.filter((g) => g.win === 1).length,
    maf: games.filter((g) => g.win === 2).length,
    rows: standings(games),
    facts: eveningFacts(A, date, games),
    prev: ds[j - 1] ?? null,
    next: ds[j + 1] ?? null,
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
  }
}
