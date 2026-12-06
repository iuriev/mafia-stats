// Сверка таблицы ников с эталоном старого nicks() (app/src/test/golden/nickTable.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { nextSort, nickFilter, nickKpis, nickRows, nickSort } from './nickTable';

type In = { part?: string; nf?: string; nq?: string; nsk?: string; nsd?: number };

describe.skipIf(!hasGolden('nickTable'))('таблица ников = старый nicks()', () => {
  const cases = hasGolden('nickTable') ? golden<In, unknown>('nickTable') : [];
  const ctx = hasGolden('nickTable') ? ctxOf(fixture()) : null!;

  cases.forEach((c, i) => {
    it(`${i}: ${JSON.stringify(c.input)}`, () => {
      const rows = nickRows(ctx);
      if (c.input.part === 'rows') return expect(plain(rows)).toEqual(c.output);
      const { nf = 'check', nq = '', nsk, nsd } = c.input;
      expect(nickFilter(ctx, rows, nf, nq, nsk, nsd).map((r) => r.n)).toEqual(c.output);
    });
  });

  it('строки кэшируются по версии правок', () => {
    expect(nickRows(ctx)).toBe(nickRows(ctx));
    expect(nickRows(ctxOf(fixture(), { ...ctx.OV }, 2))).not.toBe(nickRows(ctx));
  });

  it('плитки', () => {
    const k = nickKpis(nickRows(ctx));
    expect(k.linked + k.unl).toBe(fixture().FN.length);
    expect(k.seats).toBeLessThanOrEqual(k.seatsAll);
  });

  it('клик по заголовку', () => {
    expect(nickSort()).toEqual({ k: 'g', d: -1 });
    expect(nextSort(undefined, undefined, 'g')).toEqual({ nsk: 'g', nsd: 1 });
    expect(nextSort('g', 1, 'g')).toEqual({ nsk: 'g', nsd: -1 });
    expect(nextSort('g', 1, 'n')).toEqual({ nsk: 'n', nsd: 1 });
    expect(nextSort('n', 1, 'lg')).toEqual({ nsk: 'lg', nsd: -1 });
  });
});
