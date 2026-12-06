// Сверка «Соперников» с эталоном старого rivals() (app/src/test/golden/rivals.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { PlayerKey, SrcFilter } from '../types';
import { myAvg, rivals, rivalsOrder, sortBy, tone, type Rival } from './rivals';

type In = { src: SrcFilter; per: string; me: PlayerKey; rmin: number };

describe.skipIf(!hasGolden('rivals'))('rivals = rivals()', () => {
  const D = hasGolden('rivals') ? fixture() : null!;
  const cases = hasGolden('rivals') ? golden<In>('rivals') : [];
  it('кейсов достаточно', () => expect(cases.length).toBeGreaterThan(40));
  for (const c of cases) {
    it(`${c.input.src}/${c.input.per} ${c.input.me} rmin=${c.input.rmin}`, () => {
      const ctx = ctxOf(D);
      const { M } = selectGames(D, makeKey(ctx), c.input, c.input.me);
      const o = rivals(D, M, c.input.me, c.input.rmin, 'n', -1);
      expect(plain({ players: o.P.size, L: o.L })).toEqual(c.output);
    });
  }
});

describe('сортировки и цвет', () => {
  const row = (k: number, n: number, swp: number, owp: number, name = 'x' + k) => ({ k, n, swp, owp, name });
  it('sortBy: по полю, при равенстве больше игр; имя по возрастанию', () => {
    const L = [row(1, 5, 0.5, 0.2, 'b'), row(2, 9, 0.5, 0.1, 'a'), row(3, 7, 0.9, 0.3, 'c')];
    expect(sortBy([...L], 'swp', -1).map((o) => o.k)).toEqual([3, 2, 1]);
    expect(sortBy([...L], 'name', 1).map((o) => o.k)).toEqual([2, 1, 3]);
    expect(sortBy([...L], 'нет такого', 1).map((o) => o.k)).toEqual([2, 3, 1]);
  });
  it('rivalsOrder: n / s / o', () => {
    const L = [row(1, 5, 0.5, 0.2), row(2, 9, -1, 0.1), row(3, 7, 0.9, 0.3)] as unknown as Rival[];
    expect(rivalsOrder(L, 'n').map((o) => o.k)).toEqual([2, 3, 1]);
    expect(rivalsOrder(L, 's').map((o) => o.k)).toEqual([3, 1, 2]);
    expect(rivalsOrder(L, 'o').map((o) => o.k)).toEqual([3, 1, 2]);
  });
  it('myAvg и tone', () => {
    expect(myAvg([])).toBe(0.5);
    expect(myAvg([{ won: true }, { won: false }, { won: true }, { won: true }])).toBe(0.75);
    expect(tone(10, 40, 0.5)).toBe('color-mix(in srgb,var(--red) 90%,var(--line))');
    expect(tone(30, 40, 0.5)).toBe('color-mix(in srgb,var(--ok) 90%,var(--line))');
    expect(tone(1, 2, 0.5)).toBe('color-mix(in srgb,var(--ok) 20%,var(--line))');
  });
});
