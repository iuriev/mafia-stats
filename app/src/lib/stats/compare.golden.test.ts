// Сверка расчётов сравнения с эталонами старого кода (app/src/test/golden/compare.json).
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import type { PlayerKey } from '../types';
import { cmpAll, cmpMates, cmpMean, cmpPair, cmpPick, cmpSig, cmpStat } from './compare';

type In = { fn: string; k?: PlayerKey; a?: PlayerKey; b?: PlayerKey; lim?: number };

describe.skipIf(!hasGolden('compare'))('сравнение = старые cmp*', () => {
  const cases = hasGolden('compare') ? golden<In, unknown>('compare') : [];
  const D = hasGolden('compare') ? fixture() : null!;
  const ctx = hasGolden('compare') ? ctxOf(D) : null!;

  it('кейсы есть для всех функций', () => {
    expect(new Set(cases.map((c) => c.input.fn))).toEqual(new Set(['cmpStat', 'cmpPick', 'cmpMates', 'cmpPair', 'cmpSig', 'cmpMean']));
  });

  cases.forEach((c, i) => {
    const { fn, k, a, b, lim } = c.input;
    it(`${i}: ${fn} ${JSON.stringify(k ?? (a != null ? [a, b] : ''))}`, () => {
      let out: unknown;
      if (fn === 'cmpStat') out = cmpStat(ctx, k!);
      else if (fn === 'cmpPick') out = cmpPick(cmpStat(ctx, k!));
      else if (fn === 'cmpMates') out = cmpMates(ctx, k!, lim!);
      else if (fn === 'cmpPair') out = cmpPair(ctx, a!, b!);
      else if (fn === 'cmpSig') out = (c.output as [[number, number, number, number], number][]).map(([x]) => [x, cmpSig(...x)]);
      else if (fn === 'cmpMean') out = (c.output as [[number[], number[]], number][]).map(([x]) => [x, cmpMean(...x)]);
      expect(plain(out)).toEqual(c.output);
    });
  });

  it('cmpAll кэшируется по версии правок ников', () => {
    expect(cmpAll(ctx)).toBe(cmpAll(ctx));
    const other = ctxOf(D, { ...ctx.OV }, 2);
    expect(cmpAll(other)).not.toBe(cmpAll(ctx));
    expect(cmpAll(other).length).toBe(cmpAll(ctx).length);
  });
});
