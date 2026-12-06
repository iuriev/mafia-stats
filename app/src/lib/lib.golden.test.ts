// Сверка lib/ с эталонами старого кода (app/src/test/golden, scripts/legacy-golden.mjs).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../test/golden';
import { fcClean, fcIndex, fcMatch, lev, normNick, whoHits } from './nick';
import { code, fromCode, makeKey, roster } from './players';
import { selectGames } from './select';
import type { Game, MyGame, PlayerKey, SrcFilter } from './types';

it('тесты идут в поясе Europe/Kyiv (как эталоны)', () => {
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toMatch(/^Europe\/(Kyiv|Kiev)$/);
});

const gameFull = (g: Game | MyGame) => {
  const m = g as MyGame;
  return {
    id: g.id,
    src: g.src,
    kind: g.kind,
    no: g.no,
    date: g.date,
    win: g.win,
    seats: g.seats,
    ...(m.mi != null ? { mi: m.mi, role: m.role, won: m.won, ex: m.ex, fk: m.fk, bm: m.bm } : {}),
  };
};
const sl = (a: (Game | MyGame)[]) => ({ first: a.slice(0, 5).map(gameFull), last: a.slice(-5).map(gameFull) });

describe.skipIf(!hasGolden('data'))('selectGames = data()', () => {
  const D = hasGolden('data') ? fixture() : null!;
  for (const c of hasGolden('data') ? golden<{ src: SrcFilter; per: string; part: 'A' | 'M'; me?: PlayerKey }>('data') : []) {
    it(`${c.input.part} ${c.input.src}/${c.input.per}${c.input.me != null ? ' ' + c.input.me : ''}`, () => {
      const ctx = ctxOf(D);
      const { A, M } = selectGames(D, makeKey(ctx), c.input, c.input.me ?? D.ME);
      const out =
        c.input.part === 'A'
          ? { n: A.length, ids: A.map((g) => g.id), ...sl(A) }
          : { n: M.length, ids: M.map((g) => g.id), mi: M.map((g) => g.mi), role: M.map((g) => g.role), won: M.map((g) => g.won), ...sl(M) };
      expect(plain(out)).toEqual(c.output);
    });
  }
});

describe.skipIf(!hasGolden('roster'))('roster, code, fromCode', () => {
  const cases = hasGolden('roster') ? golden<Record<string, unknown>, unknown>('roster') : [];
  const D = hasGolden('roster') ? fixture() : null!;
  it('ростер и byLabel', () => {
    const ctx = ctxOf(D);
    expect(plain(roster(ctx).list)).toEqual(cases.find((c) => c.input.ov === 'default' && !c.input.part)!.output);
    expect(plain(roster(ctx).byLabel)).toEqual(cases.find((c) => c.input.part === 'byLabel')!.output);
  });
  it('code', () => {
    const c = cases.find((x) => x.input.fn === 'code')!;
    for (const [k, v] of c.output as [PlayerKey, string][]) expect(code(D, k)).toBe(v);
  });
  it('fromCode', () => {
    const c = cases.find((x) => x.input.fn === 'fromCode')!;
    for (const [s, v] of c.output as [string, PlayerKey | null][]) expect(fromCode(ctxOf(D), s)).toEqual(v);
  });
  it('правки ников меняют ростер и выборки', () => {
    const c = cases.find((x) => typeof x.input.ov === 'object')!;
    const ctx = ctxOf(D, c.input.ov as Record<string, number | null>, 2);
    const s = selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME);
    expect(plain({ list: roster(ctx).list, meM: s.M.length, A: s.A.length })).toEqual(c.output);
  });
});

describe.skipIf(!hasGolden('nicks'))('ники: normNick, lev, fcClean, fcMatch, whoHits, fcIndex', () => {
  const cases = hasGolden('nicks') ? golden<{ fn: string }, unknown>('nicks') : [];
  const D = hasGolden('nicks') ? fixture() : null!;
  const get = (fn: string) => cases.find((c) => c.input.fn === fn)!.output as [unknown, unknown][];
  it('normNick', () => {
    for (const [x, v] of get('normNick')) expect(normNick(x)).toBe(v);
  });
  it('lev', () => {
    for (const [[a, b], v] of get('lev') as [[string, string], number][]) expect(lev(a, b)).toBe(v);
  });
  it('fcClean', () => {
    for (const [x, v] of get('fcClean')) expect(fcClean(x)).toBe(v);
  });
  it('fcMatch', () => {
    const ctx = ctxOf(D);
    for (const [x, v] of get('fcMatch')) expect(plain(fcMatch(ctx, x))).toEqual(v);
  });
  it('whoHits', () => {
    const ctx = ctxOf(D);
    for (const [q, v] of get('whoHits') as [string, unknown][]) expect(plain(whoHits(ctx, q))).toEqual(v);
  });
  it('fcIndex', () => {
    const out = fcIndex(ctxOf(D)).map((e) => ({ k: e.k, n: e.n, a: e.a, nn: e.nn, ws: e.ws }));
    expect(plain(out)).toEqual(cases.find((c) => c.input.fn === 'fcIndex')!.output);
  });
});
