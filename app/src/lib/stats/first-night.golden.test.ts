// Сверка «Первой ночи» с эталоном старого firstNight() (app/src/test/golden/firstNight.json).
import { describe, expect, it } from 'vitest';
import { avg } from '../format';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { PlayerKey, SrcFilter } from '../types';
import { firstNight } from './first-night';

type In = { src: SrcFilter; per: string; me: PlayerKey; fn: string };

describe.skipIf(!hasGolden('firstNight'))('firstNight = firstNight()', () => {
  const D = hasGolden('firstNight') ? fixture() : null!;
  const cases = hasGolden('firstNight') ? golden<In>('firstNight') : [];
  it('кейсов достаточно', () => expect(cases.length).toBeGreaterThan(40));
  for (const c of cases) {
    it(`${c.input.src}/${c.input.per} ${c.input.me} ${c.input.fn}`, () => {
      const ctx = ctxOf(D);
      const { M } = selectGames(D, makeKey(ctx), c.input, c.input.me);
      const o = firstNight(M, c.input.fn);
      const out = {
        mine: o.mine.length,
        vs: o.vs,
        sher: o.sher,
        none: o.none,
        dk: o.dks,
        dvr: o.dvr,
        killed: o.killed.length,
        red: o.red.length,
        bm: o.bms.length ? avg(o.bms.map((g) => g.bm!)) : null,
      };
      expect(plain(out)).toEqual(c.output);
    });
  }
});
