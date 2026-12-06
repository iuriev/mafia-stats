// Обёртка воркера прогноза: через обработчик сообщений (как в sim.worker.ts) и клонирование (как postMessage)
// результат тот же до бита, что у fcSim напрямую и в эталонах старого кода (golden forecast.json).
import { describe, expect, it } from 'vitest';
import { createHost, type FromWorker } from '../../lib/calc/host';
import type { PlayerKey } from '../../lib/types';
import { ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import type { SimRow } from '../lib/forecast';
import { simForecast, type SimQuery } from './simCompute';

type In = { fn: string; keys?: (PlayerKey | null)[]; G?: number };

describe.skipIf(!hasGolden('forecast'))('воркер прогноза = fcSim', () => {
  const cases = hasGolden('forecast') ? golden<In, unknown>('forecast').filter((c) => c.input.fn === 'fcSim') : [];

  it('есть кейсы fcSim', () => expect(cases.length).toBeGreaterThan(0));

  cases.forEach((c, i) => {
    it(`${i}: ${c.input.keys!.length} игроков × ${c.input.G} игр`, () => {
      const D = fixture();
      const handle = createHost(simForecast, 'test');
      expect(handle({ t: 'init', v: 1, OV: { ...(D.OV ?? {}) }, D: structuredClone(D) })).toBeNull();
      const keys = c.input.keys!;
      const known = keys.filter((k): k is PlayerKey => k != null);
      // новички (null) в эталонах — в конце списка, как их собирает View
      expect(keys.slice(known.length).every((k) => k == null)).toBe(true);
      const q: SimQuery = { src: 'all', per: 'all', me: D.ME, keys: known, newbies: keys.slice(known.length).map((_, j) => 'новичок ' + j), fgn: c.input.G! };
      const out = structuredClone(handle({ t: 'run', id: 7, q: structuredClone(q) })) as FromWorker<SimRow[]>;
      expect(out.t).toBe('done');
      expect(out.id).toBe(7);
      if (out.t !== 'done') return;
      expect(plain(out.r)).toEqual(c.output);
      expect(out.r).toEqual(simForecast(ctxOf(D), q));
    });
  });
});
