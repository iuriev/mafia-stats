import { describe, expect, it } from 'vitest';
import { avg, fd, pct, team } from './format';
import { cmpPlayers, code, fromCode, gamesOf, initial, isF, makeKey, mapNick, method, name, resolveMe, roster } from './players';
import { periodRange, selectGames } from './select';
import type { NickCtx, RawData } from './types';

const D: RawData = {
  PL: { 1: 'Alpha', 2: 'Бета', 3: '_x' },
  FN: ['Gamma', 'Delta', 'Eps'],
  FM: { Gamma: [1, 'exact'], Delta: [null, 'none'] },
  FS: {},
  ME: 1,
  updated: '2026-03-01',
  G: [
    [
      'i1',
      'i',
      'c',
      '1',
      '2026-03-01',
      1,
      [
        [1, 1, 1, 0.5, 0, null],
        [2, 3, 0, 0, 1, null],
        [-2, 4, 0, 0, 0, null],
      ],
      0,
    ],
    [
      'f1',
      'f',
      'c',
      '7',
      '2025-12-01',
      2,
      [
        [-1, 3, null, 0.2, 0, null],
        [2, 1, null, 0, 1, 3],
        [-3, 4, null, 0, 0, null],
      ],
      0,
    ],
    [
      'f2',
      'f',
      'c',
      '8',
      '2026-03-01',
      1,
      [
        [-1, 1, null, 0, 0, null],
        [2, 3, null, 0, 0, null],
      ],
      'i1',
    ],
  ],
};
const ctx = (OV: NickCtx['OV'] = {}, v = 0): NickCtx => ({ D, OV, v });

describe('format', () => {
  it('pct, fd, team, avg', () => {
    expect(pct(1, 3)).toBe('33%');
    expect(pct(1, 0)).toBe('—');
    expect(fd('2026-03-01')).toBe('01.03.2026');
    expect([1, 2, 3, 4].map(team)).toEqual([1, 1, 2, 2]);
    expect(avg([])).toBe(0);
    expect(avg([1, 2])).toBe(1.5);
  });
});

describe('players', () => {
  it('mapNick/method: правка важнее FM, null — отвязать', () => {
    expect(mapNick(ctx(), 'Gamma')).toBe(1);
    expect(method(ctx(), 'Gamma')).toBe('exact');
    expect(mapNick(ctx({ Gamma: null }), 'Gamma')).toBeNull();
    expect(method(ctx({ Gamma: null }), 'Gamma')).toBe('none');
    expect(method(ctx({ Eps: 2 }), 'Eps')).toBe('manual');
    expect(method(ctx(), 'Eps')).toBe('none');
  });
  it('makeKey одна на контекст', () => {
    const c = ctx();
    expect(makeKey(c)).toBe(makeKey(c));
    expect(makeKey(c)(-1)).toBe(1);
    expect(makeKey(c)(-2)).toBe('f:Delta');
    expect(makeKey(c)(5)).toBe(5);
  });
  it('name, isF, initial', () => {
    expect(name(D, 2)).toBe('Бета');
    expect(name(D, 9)).toBe('#9');
    expect(name(D, 'f:Eps')).toBe('Eps');
    expect(isF('f:Eps')).toBe(true);
    expect(isF(1)).toBe(false);
    expect(initial(D, 2)).toBe('Б');
    expect(initial(D, 3)).toBe('X');
  });
  it('code/fromCode', () => {
    expect(code(D, 2)).toBe('p2');
    expect(code(D, 'f:Delta')).toBe('f1');
    expect(code(D, 'f:нет')).toBe('p1');
    expect(fromCode(ctx(), 'p2')).toBe(2);
    expect(fromCode(ctx(), 'p99')).toBeNull();
    expect(fromCode(ctx(), 'f0')).toBe(1);
    expect(fromCode(ctx(), 'f2')).toBe('f:Eps');
    expect(fromCode(ctx(), 'f9')).toBeNull();
  });
  it('cmpPlayers: старый вид B, пара A.B, неизвестные и одинаковые', () => {
    const c = ctx();
    expect(cmpPlayers(c, '', 1)).toEqual({ A: 1, B: null });
    expect(cmpPlayers(c, 'p2', 1)).toEqual({ A: 1, B: 2 });
    expect(cmpPlayers(c, 'f2.p2', 1)).toEqual({ A: 'f:Eps', B: 2 });
    expect(cmpPlayers(c, 'p99.p2', 1)).toEqual({ A: 1, B: 2 });
    expect(cmpPlayers(c, 'p2.p99', 1)).toEqual({ A: 2, B: null });
    // f0 связан с uid 1 — тот же игрок, что слева
    expect(cmpPlayers(c, 'p1.f0', 2)).toEqual({ A: 1, B: null });
    expect(cmpPlayers(c, 'p1', 1)).toEqual({ A: 1, B: null });
  });
  it('roster: дубли fiim не считаются, кэш на контекст', () => {
    const c = ctx();
    const r = roster(c);
    expect(r.list).toEqual([
      [1, 2],
      [2, 2],
      ['f:Delta', 1],
      ['f:Eps', 1],
    ]);
    expect(r.byLabel.get('Delta (fiim)')).toBe('f:Delta');
    expect(roster(c)).toBe(r);
    expect(roster(ctx({ Gamma: null }, 1)).list[0]).toEqual([2, 2]);
    expect(gamesOf(c, 'f:Eps')).toBe(1);
    expect(gamesOf(c, 77)).toBe(0);
  });
  it('resolveMe', () => {
    expect(resolveMe(ctx(), 2)).toBe(2);
    expect(resolveMe(ctx(), 77)).toBe(1);
    expect(resolveMe(ctx(), null)).toBe(1);
  });
});

describe('selectGames', () => {
  it('фильтры источника и периода, мемоизация', () => {
    const c = ctx();
    const k = makeKey(c);
    const all = selectGames(D, k, { src: 'all', per: 'all' }, 1);
    expect(all.A.map((g) => g.id)).toEqual(['i1', 'f1']);
    expect(all.M.map((g) => [g.id, g.mi, g.role, g.won])).toEqual([
      ['i1', 0, 1, true],
      ['f1', 0, 3, true],
    ]);
    expect(selectGames(D, k, { src: 'all', per: 'all' }, 1)).toBe(all);
    expect(selectGames(D, k, { src: 'f', per: 'all' }, 1).A.map((g) => g.id)).toEqual(['f1', 'f2']);
    expect(selectGames(D, k, { src: 'all', per: '2025' }, 1).A.map((g) => g.id)).toEqual(['f1']);
    expect(selectGames(D, k, { src: 'all', per: 'd90' }, 1).A.map((g) => g.id)).toEqual(['i1', 'f1']);
  });
  it('periodRange', () => {
    expect(periodRange(D, '2025')).toEqual(['2025-01-01', '2025-12-31']);
    expect(periodRange(D, 'all')).toEqual(['', '9999']);
  });
});
