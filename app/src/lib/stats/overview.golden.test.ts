// Сверка «Обзора» с эталоном старого overview() (app/src/test/golden/overview.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { PlayerKey, SrcFilter } from '../types';
import { cumChart, overviewStats } from './overview';

type In = { src: SrcFilter; per: string; me: PlayerKey };

describe.skipIf(!hasGolden('overview'))('overviewStats = overview()', () => {
  const D = hasGolden('overview') ? fixture() : null!;
  const cases = hasGolden('overview') ? golden<In>('overview') : [];
  it('кейсов достаточно', () => expect(cases.length).toBeGreaterThan(20));
  for (const c of cases) {
    it(`${c.input.src}/${c.input.per} ${c.input.me}`, () => {
      const ctx = ctxOf(D);
      const { M } = selectGames(D, makeKey(ctx), c.input, c.input.me);
      const o = overviewStats(M);
      const out = o ? { ...o, evenings: o.evenings.map(([d, gs]) => [d, gs.map((g) => [g.id, g.role, g.won])]) } : { empty: true };
      expect(plain(out)).toEqual(c.output);
    });
  }
});

describe('cumChart = drawCum()', () => {
  it('точки, сетка и последняя точка', () => {
    const c = cumChart([{ won: true }, { won: false }, { won: true }, { won: true }], 452, 230)!;
    // x: 40 + i*(452-52)/3; y(v) = 10 + (1-v)*194
    expect(c.points).toBe('40.0,10.0 173.3,107.0 306.7,74.7 440.0,58.5');
    expect(c.grid.map((g) => g.y)).toEqual([204, 155.5, 107, 58.5, 10]);
    expect(c.last).toEqual({ x: 440, y: 58.5, pct: 75 });
    expect(c.area).toBe('40,204 ' + c.points + ' 440,204');
  });
  it('пусто или ширина 0 — ничего', () => {
    expect(cumChart([], 400, 230)).toBeNull();
    expect(cumChart([{ won: true }], 0, 230)).toBeNull();
  });
  it('одна игра — точка у левого края', () => {
    expect(cumChart([{ won: false }], 400, 230)!.points).toBe('40.0,204.0');
  });
});
