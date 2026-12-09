// Рекорды и ачивки: личные рекорды каждого игрока за выборку, рекорды клуба (лучший из личных), ачивки с уровнями.
// Хронология — дата, источник, номер игры (parseFloat). Вечер = источник + дата.
import { team } from '../format';
import { isGuest } from '../players';
import type { Game, PlayerKey } from '../types';

export type RecKey = 'winStreak' | 'sherStreak' | 'donStreak' | 'perfect' | 'weekStreak';
export const REC_KEYS: RecKey[] = ['winStreak', 'sherStreak', 'donStreak', 'perfect', 'weekStreak'];
/** Идеальный вечер — от стольких игр. */
export const PERFECT_MIN = 4;

/** Значение рекорда и игра, где он достигнут (для серий — последняя игра серии, для вечера — последняя игра вечера;
 *  для идеальных вечеров v — сколько их было, игра — из последнего). from — первая игра серии. */
export interface RecVal {
  v: number;
  id: string;
  date: string;
  from?: { id: string; date: string };
}
export type Recs = Record<RecKey, RecVal | null>;

export interface PlayerStats {
  k: PlayerKey;
  recs: Recs;
  n: number;
  sherW: number;
  donW: number;
  /** Первый идеальный вечер. */
  first: { perfect: RecVal | null };
}

export interface ClubRec extends RecVal {
  k: RecKey;
  who: PlayerKey;
}

const num = (no: string) => parseFloat(no) || 0;
export function chrono(A: Game[]): Game[] {
  return [...A].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.src < b.src ? -1 : a.src > b.src ? 1 : num(a.no) - num(b.no)));
}

interface Acc {
  st: PlayerStats;
  run: Record<'win' | 'sher' | 'don', number>;
  /** Первая игра текущей серии. */
  start: Record<'win' | 'sher' | 'don', Game | null>;
  perfN: number;
  ev: string;
  evGames: number;
  evWins: number;
  evLast: Game | null;
}

/** Понедельник недели даты 'YYYY-MM-DD' (UTC, без часовых поясов). */
export function weekOf(date: string): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

const better = (cur: RecVal | null, v: number) => !cur || v > cur.v;

const cache = new WeakMap<Game[], Map<PlayerKey, PlayerStats>>();

/** Личные рекорды и счётчики всех игроков выборки. */
export function allStats(A: Game[]): Map<PlayerKey, PlayerStats> {
  const hit = cache.get(A);
  if (hit) return hit;
  const G = chrono(A);
  const acc = new Map<PlayerKey, Acc>();
  const get = (k: PlayerKey) => {
    let a = acc.get(k);
    if (!a) {
      const recs = Object.fromEntries(REC_KEYS.map((r) => [r, null])) as Recs;
      a = {
        st: { k, recs, n: 0, sherW: 0, donW: 0, first: { perfect: null } },
        run: { win: 0, sher: 0, don: 0 },
        start: { win: null, sher: null, don: null },
        perfN: 0,
        ev: '',
        evGames: 0,
        evWins: 0,
        evLast: null,
      };
      acc.set(k, a);
    }
    return a;
  };
  const set = (a: Acc, r: RecKey, v: number, g: Game, from?: Game | null) => {
    if (better(a.st.recs[r], v)) a.st.recs[r] = { v, id: g.id, date: g.date, ...(from ? { from: { id: from.id, date: from.date } } : {}) };
  };
  const closeEvening = (a: Acc) => {
    const g = a.evLast;
    if (!g) return;
    if (a.evGames >= PERFECT_MIN && a.evWins === a.evGames) {
      a.perfN++;
      set(a, 'perfect', a.perfN, g);
      a.st.first.perfect ??= { v: a.evGames, id: g.id, date: g.date };
    }
  };

  // «недель подряд»: недели (пн–вс), в которые клуб играл; неделя без игр клуба серию не обрывает
  const weeks = [...new Set(G.map((g) => weekOf(g.date)))];
  const wIdx = new Map(weeks.map((w, i) => [w, i]));
  const lastWeek = new Map<PlayerKey, { i: number; run: number; from: Game }>();

  for (const g of G) {
    const ev = g.src + g.date;
    for (const s of g.seats) {
      if (isGuest(s.k)) continue;
      const a = get(s.k);
      if (a.ev !== ev) {
        closeEvening(a);
        a.ev = ev;
        a.evGames = a.evWins = 0;
        // недели подряд
        const wi = wIdx.get(weekOf(g.date))!;
        const lw = lastWeek.get(s.k);
        if (!lw || lw.i !== wi) {
          const cont = !!lw && lw.i === wi - 1;
          const run = cont ? lw.run + 1 : 1;
          const from = cont ? lw.from : g;
          lastWeek.set(s.k, { i: wi, run, from });
          set(a, 'weekStreak', run, g, from);
        }
      }
      const won = team(s.r) === g.win;
      a.st.n++;
      a.evGames++;
      a.evWins += +won;
      a.evLast = g;

      const step = (r: 'win' | 'sher' | 'don', rec: RecKey) => {
        if (!a.run[r]) a.start[r] = g;
        a.run[r] = won ? a.run[r] + 1 : 0;
        if (a.run[r]) set(a, rec, a.run[r], g, a.start[r]);
      };
      step('win', 'winStreak');
      if (s.r === 2) {
        step('sher', 'sherStreak');
        if (won) a.st.sherW++;
      }
      if (s.r === 4) {
        step('don', 'donStreak');
        if (won) a.st.donW++;
      }
    }
  }
  for (const a of acc.values()) closeEvening(a);
  const out = new Map([...acc].map(([k, a]) => [k, a.st]));
  cache.set(A, out);
  return out;
}

/** Рекорды клуба: лучший личный рекорд; при равенстве — кто достиг раньше. */
export function clubRecords(A: Game[]): ClubRec[] {
  const st = [...allStats(A).values()];
  const out: ClubRec[] = [];
  for (const k of REC_KEYS) {
    let best: ClubRec | null = null;
    for (const p of st) {
      const r = p.recs[k];
      if (!r) continue;
      if (!best || r.v > best.v || (r.v === best.v && r.date < best.date)) best = { ...r, k, who: p.k };
    }
    if (best) out.push(best);
  }
  return out;
}

export type AchKey = 'games' | 'sherW' | 'donW' | 'winStreak' | 'perfect';
export interface Ach {
  k: AchKey;
  /** Текущее значение (для разовых — 1/0). */
  v: number;
  /** Уровни; для разовых — [1]. */
  tiers: number[];
  /** Сколько уровней взято. */
  got: number;
  /** Следующий уровень или null, если всё взято. */
  next: number | null;
  /** Для разовых — когда впервые. */
  when: RecVal | null;
}

export const TIERS: Record<'games' | 'sherW' | 'donW' | 'winStreak', number[]> = {
  games: [100, 250, 500, 1000],
  sherW: [10, 25, 50],
  donW: [10, 25, 50],
  winStreak: [5, 7, 10],
};

export function achievements(p: PlayerStats): Ach[] {
  const tiered = (k: keyof typeof TIERS, v: number): Ach => {
    const tiers = TIERS[k];
    const got = tiers.filter((x) => v >= x).length;
    return { k, v, tiers, got, next: tiers[got] ?? null, when: null };
  };
  const once = (k: 'perfect'): Ach => {
    const when = p.first[k];
    return { k, v: when ? 1 : 0, tiers: [1], got: when ? 1 : 0, next: when ? null : 1, when };
  };
  return [tiered('games', p.n), tiered('sherW', p.sherW), tiered('donW', p.donW), tiered('winStreak', p.recs.winStreak?.v ?? 0), once('perfect')];
}
