// Сверка «Игроков и рейтинга клуба» с эталоном старого club() (app/src/test/golden/club.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { PlayerKey, SrcFilter } from '../types';
import { club, clubDetail } from './club';

type In = { src: SrcFilter; per: string; cmin: number };
type Out = { detail?: [PlayerKey, unknown][] };

describe.skipIf(!hasGolden('club'))('club = club()', () => {
  const D = hasGolden('club') ? fixture() : null!;
  const cases = hasGolden('club') ? golden<In, Out>('club') : [];
  it('кейсов достаточно', () => expect(cases.length).toBeGreaterThanOrEqual(18));
  for (const c of cases) {
    it(`${c.input.src}/${c.input.per} cmin=${c.input.cmin}`, () => {
      const ctx = ctxOf(D);
      const { A } = selectGames(D, makeKey(ctx), c.input, D.ME);
      const o = club(D, A, c.input.cmin, 'n', -1);
      const out: Record<string, unknown> = {
        A: A.length,
        players: o.P.size,
        redW: o.redW,
        shFK: o.shFK,
        kills: o.kills,
        seatFK: o.seatFK,
        L: o.L.map(({ dv: _dv, kb: _kb, mate: _m, ...x }) => x),
      };
      if (c.output.detail)
        out.detail = c.output.detail.map(([cp]) => {
          const p = o.P.get(cp);
          return [cp, p ? { n: p.n, w: p.w, ex: p.ex, fk: p.fk, dn: p.dn, dsh: p.dsh, dnone: p.dnone, ...clubDetail(p) } : null];
        });
      expect(plain(out)).toEqual(c.output);
    });
  }
});
