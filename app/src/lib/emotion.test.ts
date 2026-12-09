// Третий источник — emotion.games: связь игроков, гости, фильтр источников.
import { describe, expect, it } from 'vitest';
import { fcMatch } from './nick';
import { code, emoOnlyGuests, isF, isGuest, makeKey, mapEmo, methodEmo, name, roster } from './players';
import { rosterBy, selectGames, srcPass, srcSet, srcValue } from './select';
import { club } from './stats/club';
import { cmpMates, cmpStat } from './stats/compare';
import { rivals } from './stats/rivals';
import { E0, type NickCtx, type RawData, type RawGame, type RawSeat } from './types';

/** Место: p — uid, или -(E0+id) для игрока emotion. */
const seat = (p: number, r: 1 | 2 | 3 | 4, ex = 0, fk = 0): RawSeat => [p, r, null, ex, fk, null];
const E = (id: number) => -(E0 + id);

const D: RawData = {
  PL: { 1: 'Alpha', 2: 'Бета' },
  FN: ['Gamma'],
  FM: { Gamma: [2, 'exact'] },
  FS: {},
  EP: { 10: 'Alpha', 11: 'Гість', 12: 'Ще гість', 13: 'Beta2' },
  EM: { 10: [1, 'nick'] },
  ES: { 10: [2, '2026-11-01', '2026-11-02'], 11: [2, '2026-11-01', '2026-11-02'] },
  ME: 1,
  updated: '2026-11-02',
  G: [
    ['i1', 'i', 'c', '1', '2026-10-01', 1, [seat(1, 1), seat(2, 3)], 0],
    ['f1', 'f', 'c', '7', '2026-10-01', 2, [seat(-1, 1), seat(1, 3)], 'i1'],
    // emotion: Alpha (связан) против гостя
    ['e5', 'e', 't', '5', '2026-11-01', 2, [seat(E(10), 4, 0.5), seat(E(11), 1, 0, 1)], 0],
    // emotion: за столом только гости — не считается нигде
    ['e6', 'e', 'c', '6', '2026-11-02', 1, [seat(E(11), 1), seat(E(12), 3)], 0],
    // emotion: Beta2 связан вручную (через правку) — тогда игра считается
    ['e7', 'e', 'c', '7', '2026-11-02', 1, [seat(E(13), 1), seat(E(12), 3)], 0],
  ],
};
const ctx = (OV: NickCtx['OV'] = {}, v = 0): NickCtx => ({ D, OV, v });

describe('игроки emotion', () => {
  it('mapEmo/methodEmo: правка e:<id> важнее автоматической связи', () => {
    expect(mapEmo(ctx(), '10')).toBe(1);
    expect(methodEmo(ctx(), '10')).toBe('nick');
    expect(mapEmo(ctx(), '11')).toBeNull();
    expect(methodEmo(ctx(), '11')).toBe('none');
    expect(mapEmo(ctx({ 'e:10': null }), '10')).toBeNull();
    expect(methodEmo(ctx({ 'e:10': null }), '10')).toBe('none');
    expect(mapEmo(ctx({ 'e:13': 2 }), '13')).toBe(2);
    expect(methodEmo(ctx({ 'e:13': 2 }), '13')).toBe('manual');
    const { EM: _, ...noEM } = D;
    expect(mapEmo({ D: noEM, OV: {}, v: 0 }, '10')).toBeNull();
  });

  it('ключи: связанный — uid, без связи — гость e:<id>', () => {
    const KEY = makeKey(ctx());
    expect(KEY(E(10))).toBe(1);
    expect(KEY(E(11))).toBe('e:11');
    expect(isGuest('e:11')).toBe(true);
    expect(isGuest('f:Gamma')).toBe(false);
    expect(isGuest(1)).toBe(false);
    expect(isF('e:11')).toBe(false);
    expect(isF('f:Gamma')).toBe(true);
    expect(name(D, 'e:11')).toBe('Гість');
    expect(name(D, 'e:99')).toBe('#99');
    expect(name({ PL: {} }, 'e:11')).toBe('#11');
    expect(code(D, 'e:11')).toBe('p1');
  });

  it('гостей нет в ростере; игра emotion из одних гостей пропускается', () => {
    const c = ctx();
    expect(roster(c).list.map(([k]) => k)).toEqual([1, 2]);
    const KEY = makeKey(c);
    const [, , e5, e6, e7] = D.G as [RawGame, RawGame, RawGame, RawGame, RawGame];
    expect(emoOnlyGuests(e5, KEY)).toBe(false);
    expect(emoOnlyGuests(e6, KEY)).toBe(true);
    expect(emoOnlyGuests(e7, KEY)).toBe(true);
    expect(emoOnlyGuests(D.G[0]!, KEY)).toBe(false);
    // правка связывает Beta2 с Бетой — игра e7 и Бета в ней считаются
    const c2 = ctx({ 'e:13': 2 }, 1);
    expect(emoOnlyGuests(e7, makeKey(c2))).toBe(false);
    expect(roster(c2).list).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('ники emotion — написания игрока для поиска', () => {
    expect(fcMatch(ctx({ 'e:13': 2 }, 2), 'Beta2')[0]).toMatchObject({ k: 2, a: 'Beta2' });
  });
});

describe('фильтр источников', () => {
  it('srcSet/srcValue: all и пустое — все; порядок букв i, f, e', () => {
    expect([...srcSet('all')]).toEqual(['i', 'f', 'e']);
    expect([...srcSet('')]).toEqual(['i', 'f', 'e']);
    expect([...srcSet('xyz')]).toEqual(['i', 'f', 'e']);
    expect([...srcSet('ei')]).toEqual(['i', 'e']);
    expect(srcValue(['e', 'i'])).toBe('ie');
    expect(srcValue(['f', 'e', 'i'])).toBe('all');
    expect(srcValue([])).toBe('all');
    expect(srcValue(['f'])).toBe('f');
  });

  it('srcPass: дубль fiim отбрасывается, только если выбран imafia', () => {
    const f1 = D.G[1]!;
    expect(srcPass(srcSet('all'), f1)).toBe(false);
    expect(srcPass(srcSet('fe'), f1)).toBe(true);
    expect(srcPass(srcSet('ie'), f1)).toBe(false);
  });

  it('selectGames: emotion включается и выключается, гостевые игры не попадают', () => {
    const c = ctx();
    const KEY = makeKey(c);
    const ids = (src: string) => selectGames(D, KEY, { src, per: 'all' }, 1).A.map((g) => g.id);
    expect(ids('all')).toEqual(['i1', 'e5']);
    expect(ids('if')).toEqual(['i1']);
    expect(ids('e')).toEqual(['e5']);
    expect(ids('fe')).toEqual(['f1', 'e5']);
    const M = selectGames(D, KEY, { src: 'e', per: 'all' }, 1).M;
    expect(M.map((g) => [g.id, g.role, g.won, g.ex])).toEqual([['e5', 4, true, 0.5]]);
  });

  it('rosterBy: игроки и число игр по фильтрам, без гостей; кэш', () => {
    const c = ctx();
    expect(rosterBy(c, { src: 'all', per: 'all' })).toEqual([
      [1, 2],
      [2, 1],
    ]);
    expect(rosterBy(c, { src: 'e', per: 'all' })).toEqual([[1, 1]]);
    expect(rosterBy(c, { src: 'f', per: 'all' })).toEqual([
      [2, 1],
      [1, 1],
    ]);
    expect(rosterBy(c, { src: 'all', per: '2025' })).toEqual([]);
    expect(rosterBy(c, { src: 'e', per: 'all' })).toBe(rosterBy(c, { src: 'e', per: 'all' }));
  });

  it('гости не попадают в списки клуба, соперников и сравнения', () => {
    const c = ctx();
    const KEY = makeKey(c);
    const sel = selectGames(D, KEY, { src: 'all', per: 'all' }, 1);
    expect(club(D, sel.A, 0, 'n', -1).L.map((o) => o.k)).toEqual([1, 2]);
    expect(rivals(D, sel.M, 1, 0, 'n', -1).L.map((o) => o.k)).toEqual([2]);
    expect(cmpMates(c, 1, 8)).toEqual([[2, 1]]);
    expect(cmpStat(c, 1).n).toBe(2);
    expect(cmpStat(c, 1, 'if').n).toBe(1);
  });
});
