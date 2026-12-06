// Сверка расчётов «Визуализаций» с эталоном старого кода (app/src/test/golden/viz.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { PlayerKey, SrcFilter } from '../types';
import { calendar, netSummary, partners, profile, rolling, tableRows } from './viz';

interface In {
  src: SrcFilter;
  per: string;
  me: PlayerKey;
}
interface Out {
  n: number;
  profile: unknown;
  partners: unknown;
  net: unknown;
  table: unknown;
  cal: unknown;
  rolling?: unknown;
}

describe.skipIf(!hasGolden('viz'))('viz = старый код', () => {
  const D = hasGolden('viz') ? fixture() : null!;
  for (const c of hasGolden('viz') ? golden<In, Out>('viz') : []) {
    it(`${c.input.src}/${c.input.per} ${c.input.me}`, () => {
      const ctx = ctxOf(D);
      const me = c.input.me;
      const { A, M } = selectGames(D, makeKey(ctx), c.input, me);
      const o = c.output;
      expect(M.length).toBe(o.n);
      expect(plain(profile(A, me))).toEqual(o.profile);
      expect(plain(partners(M, me))).toEqual(o.partners);
      const ns = netSummary(M, me);
      const ks = (a: { k: PlayerKey }[]) => a.map((x) => x.k);
      expect(
        plain(
          ns && {
            AV: ns.AV,
            skew: ns.skew.map((x) => [x.k, x.d]),
            sk: ns.sk ? ns.sk.k : null,
            bestP: ks(ns.bestP),
            worstP: ks(ns.worstP),
            hardO: ks(ns.hardO),
            easyO: ks(ns.easyO),
            green: ks(ns.green),
            neutral: ks(ns.neutral),
          },
        ),
      ).toEqual(o.net);
      expect(plain([0, 1, 2, 3, 4].map((vr) => [vr, tableRows(M, vr)]))).toEqual(o.table);
      const cal = calendar(M);
      expect(
        plain({
          years: cal.years,
          byD: Object.keys(cal.byD)
            .sort()
            .map((d) => [d, cal.byD[d]]),
        }),
      ).toEqual(o.cal);
      if (o.rolling !== undefined) {
        expect(plain([10, 20, 40].flatMap((w) => [0, 1, 2, 3, 4].map((vr) => [w, vr, rolling(vr === 0 ? M : M.filter((g) => g.role === vr), w)])))).toEqual(
          o.rolling,
        );
      } else expect(c.input.per).not.toBe('all');
    });
  }
});
