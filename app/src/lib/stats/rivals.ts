// «Соперники»: мои результаты с каждым игроком — вместе, против, доны (расчёт из rivals() в site/index.html).
import { team } from '../format';
import { isGuest, name } from '../players';
import type { MyGame, PlayerKey, RawData } from '../types';

export interface RivalAcc {
  k: PlayerKey;
  /** Игр вместе. */
  n: number;
  /** В одной команде: игр / моих побед. */
  sn: number;
  sw: number;
  /** Против него: игр / моих побед. */
  on: number;
  ow: number;
  /** Он дон, я красный: игр / он убил меня первым / мои победы. */
  dn: number;
  dk: number;
  dw: number;
  /** Я дон, он красный: игр / я убил его первым / мои победы. */
  mn: number;
  mk: number;
  mw: number;
  /** Я дон, он шериф: игр / я убил его первым / мои победы. */
  sh: number;
  shk: number;
  shw: number;
}

export interface Rival extends RivalAcc {
  name: string;
  /** Доля моих побед вместе / против; -1, если таких игр нет. */
  swp: number;
  owp: number;
}

export interface Rivals {
  /** Все, с кем я играл. */
  P: Map<PlayerKey, RivalAcc>;
  /** Не меньше rmin игр вместе, отсортированы по sort/dir (при равенстве — больше игр). */
  L: Rival[];
}

/** Сортировка таблицы: поле и направление (S.sort, S.dir). */
export function sortBy<T extends { n: number }>(L: T[], k: string, dir: number): T[] {
  const get = (o: T) => (o as unknown as Record<string, number | string>)[k]!;
  return L.sort((a, b) => (get(a) < get(b) ? -1 : get(a) > get(b) ? 1 : 0) * dir || b.n - a.n);
}

export function rivals(D: Pick<RawData, 'PL'>, M: MyGame[], me: PlayerKey, rmin: number, sort: string, dir: number): Rivals {
  const P = new Map<PlayerKey, RivalAcc>();
  for (const g of M) {
    const mt = team(g.role);
    const won = +g.won;
    for (const s of g.seats) {
      if (s.k === me || isGuest(s.k)) continue;
      let o = P.get(s.k);
      if (!o) {
        o = { k: s.k, n: 0, sn: 0, sw: 0, on: 0, ow: 0, dn: 0, dk: 0, mn: 0, mk: 0, sh: 0, shk: 0, dw: 0, mw: 0, shw: 0 };
        P.set(s.k, o);
      }
      o.n++;
      if (team(s.r) === mt) {
        o.sn++;
        o.sw += won;
      } else {
        o.on++;
        o.ow += won;
      }
      if (s.r === 4 && g.role < 3) {
        o.dn++;
        o.dk += g.fk;
        o.dw += won;
      }
      if (g.role === 4 && s.r < 3) {
        o.mn++;
        o.mk += s.fk;
        o.mw += won;
      }
      if (g.role === 4 && s.r === 2) {
        o.sh++;
        o.shk += s.fk;
        o.shw += won;
      }
    }
  }
  const L = [...P.values()].filter((o) => o.n >= rmin).map((o) => ({ ...o, name: name(D, o.k), swp: o.sn ? o.sw / o.sn : -1, owp: o.on ? o.ow / o.on : -1 }));
  sortBy(L, sort, dir);
  return { P, L };
}

/** Порядок списка «Вместе и против» (S.rsort): n — больше игр, s — лучше вместе, o — лучше против. */
export function rivalsOrder(L: Rival[], rsort: string): Rival[] {
  const rk = rsort === 's' ? 'swp' : rsort === 'o' ? 'owp' : 'n';
  return [...L].sort((a, b) => b[rk] - a[rk] || b.n - a.n);
}

/** Мой средний процент побед (доля); без игр — 0.5. */
export const myAvg = (M: Pick<MyGame, 'won'>[]): number => (M.length ? M.filter((g) => g.won).length / M.length : 0.5);

/** Цвет половинки полосы: насколько доля w/n отличается от моего среднего и сколько игр. */
export function tone(w: number, n: number, AV: number): string {
  const d = w / n - AV,
    a = Math.min(1, Math.abs(d) / 0.18) * Math.min(1, n / 40);
  return `color-mix(in srgb,var(${d >= 0 ? '--ok' : '--red'}) ${Math.round(20 + a * 70)}%,var(--line))`;
}
