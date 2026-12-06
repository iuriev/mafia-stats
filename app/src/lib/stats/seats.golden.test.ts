// Сверка «Рассадки» с эталонами старых seats() и seatRank() (app/src/test/golden/seats.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { PlayerKey, SrcFilter } from '../types';
import { heatBg, seatRank, seatRankView, seatRows, seatTag } from './seats';

type In = { src: SrcFilter; per: string; me: PlayerKey };

describe.skipIf(!hasGolden('seats'))('seatRows, seatRank = seats(), seatRank()', () => {
  const D = hasGolden('seats') ? fixture() : null!;
  const cases = hasGolden('seats') ? golden<In>('seats') : [];
  it('кейсов достаточно, есть пустые и непустые seatRank', () => {
    expect(cases.length).toBeGreaterThan(20);
    expect(cases.some((c) => (c.output as { rank: unknown }).rank === null)).toBe(true);
  });
  for (const c of cases) {
    it(`${c.input.src}/${c.input.per} ${c.input.me}`, () => {
      const { M } = selectGames(D, makeKey(ctxOf(D)), c.input, c.input.me);
      expect(plain({ r: seatRows(M), rank: seatRank(M) })).toEqual(c.output);
    });
  }
});

describe('seats: оформление', () => {
  it('heatBg: меньше 3 игр без заливки, цвет и яркость по отклонению от 50%', () => {
    expect(heatBg(2, 2)).toBeNull();
    expect(heatBg(3, 4)).toBe('color-mix(in srgb,var(--ok) 23%,transparent)');
    expect(heatBg(1, 4)).toBe('color-mix(in srgb,var(--red) 23%,transparent)');
    expect(heatBg(2, 4)).toBe('color-mix(in srgb,var(--ok) 0%,transparent)');
  });
  it('seatTag и порядок мест', () => {
    const base = { w: 0, p: 0, d: 0 };
    expect(seatTag({ ...base, s: 1, n: 9, z: 3 })).toBe('few');
    expect(seatTag({ ...base, s: 1, n: 10, z: 0.9 })).toBe('good');
    expect(seatTag({ ...base, s: 1, n: 10, z: -0.9 })).toBe('bad');
    expect(seatTag({ ...base, s: 1, n: 10, z: 0.5 })).toBe('usual');
    const v = seatRankView({
      AV: 0.5,
      R: [
        { s: 1, n: 20, w: 5, p: 0.25, d: -0.25, z: -2 },
        { s: 2, n: 20, w: 15, p: 0.75, d: 0.25, z: 2 },
        { s: 3, n: 5, w: 5, p: 1, d: 0.5, z: 2 },
      ],
    });
    expect(v.sorted.map((r) => r.s)).toEqual([3, 2, 1]);
    expect(v.span).toBe(0.5);
    expect(v.good.map((r) => r.s)).toEqual([2]);
    expect(v.bad.map((r) => r.s)).toEqual([1]);
  });
});
