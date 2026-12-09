// «Игроки и рейтинг клуба»: все игроки по ролям, место первой жертвы, профиль игрока
// (расчёт из club() в site/index.html).
import { team } from '../format';
import { isGuest, name } from '../players';
import type { Game, PlayerKey, RawData, Role } from '../types';
import { sortBy } from './rivals';

export interface ClubAcc {
  k: PlayerKey;
  n: number;
  w: number;
  /** Сумма доп. баллов. */
  ex: number;
  /** Сколько раз убит первым. */
  fk: number;
  /** По ролям: [игр, побед]. */
  r: Record<Role, [number, number]>;
  /** Доном: кого убивал первым. */
  dv: Map<PlayerKey, number>;
  /** Игр доном, из них шериф убит первым, без отстрела. */
  dn: number;
  dsh: number;
  dnone: number;
  /** Кто (дон) убивал его первым. */
  kb: Map<PlayerKey, number>;
  /** Партнёры по команде: [игр, побед]. */
  mate: Map<PlayerKey, [number, number]>;
}

export interface ClubRow extends ClubAcc {
  name: string;
  wp: number;
  ea: number;
  /** % побед по ролям; -1 — не играл роль. */
  r1: number;
  r2: number;
  r3: number;
  r4: number;
}

export interface Club {
  P: Map<PlayerKey, ClubAcc>;
  L: ClubRow[];
  redW: number;
  shFK: number;
  kills: number;
  /** Сколько раз каждое место (слот 1–10) убито первым. */
  seatFK: number[];
}

export function club(D: Pick<RawData, 'PL'>, A: Game[], cmin: number, cs: string, cd: number): Club {
  const P = new Map<PlayerKey, ClubAcc>();
  let redW = 0,
    shFK = 0,
    kills = 0;
  const seatFK: number[] = Array(10).fill(0);
  const get = (k: PlayerKey) => {
    let o = P.get(k);
    if (!o) {
      o = {
        k,
        n: 0,
        w: 0,
        ex: 0,
        fk: 0,
        r: { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] },
        dv: new Map(),
        dn: 0,
        dsh: 0,
        dnone: 0,
        kb: new Map(),
        mate: new Map(),
      };
      P.set(k, o);
    }
    return o;
  };
  for (const g of A) {
    if (g.win === 1) redW++;
    const vi = g.seats.findIndex((s) => s.fk);
    const v = g.seats[vi];
    if (v) {
      kills++;
      seatFK[vi] = seatFK[vi]! + 1;
      if (v.r === 2) shFK++;
    }
    const don = g.seats.find((s) => s.r === 4);
    for (const s of g.seats) {
      if (isGuest(s.k)) continue; // гость emotion: за столом сидит, в список игроков не попадает
      const o = get(s.k);
      const won = +(team(s.r) === g.win);
      o.n++;
      o.w += won;
      o.ex += s.ex;
      o.fk += s.fk;
      o.r[s.r][0]++;
      o.r[s.r][1] += won;
      if (s.r === 4) {
        o.dn++;
        if (!v) o.dnone++;
        else {
          o.dv.set(v.k, (o.dv.get(v.k) || 0) + 1);
          if (v.r === 2) o.dsh++;
        }
      }
      if (s.fk && don) o.kb.set(don.k, (o.kb.get(don.k) || 0) + 1);
      for (const t of g.seats) {
        if (t.k !== s.k && team(t.r) === team(s.r)) {
          const m = o.mate.get(t.k) || [0, 0];
          m[0]++;
          m[1] += won;
          o.mate.set(t.k, m);
        }
      }
    }
  }
  const rr = (o: ClubAcc, r: Role) => (o.r[r][0] ? o.r[r][1] / o.r[r][0] : -1);
  const L = [...P.values()]
    .filter((o) => o.n >= cmin)
    .map((o) => ({ ...o, name: name(D, o.k), wp: o.w / o.n, ea: o.ex / o.n, r1: rr(o, 1), r2: rr(o, 2), r3: rr(o, 3), r4: rr(o, 4) }));
  sortBy(L, cs, cd);
  return { P, L, redW, shFK, kills, seatFK };
}

export interface ClubDetail {
  /** Доном: кого убивал первым, по убыванию. */
  dv: [PlayerKey, number][];
  /** Кто убивал его первым, по убыванию. */
  kb: [PlayerKey, number][];
  /** Партнёры от 5 игр в одной команде, по доле побед. */
  mates: [PlayerKey, [number, number]][];
}

/** Профиль игрока клуба: топы для полос. */
export function clubDetail(o: ClubAcc): ClubDetail {
  const top = (m: Map<PlayerKey, number>) => [...m].filter(([k]) => !isGuest(k)).sort((a, b) => b[1] - a[1]);
  const mates = [...o.mate].filter(([k, x]) => x[0] >= 5 && !isGuest(k)).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]);
  return { dv: top(o.dv), kb: top(o.kb), mates };
}
