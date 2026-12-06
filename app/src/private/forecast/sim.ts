// Клиент воркера прогноза. new Worker(new URL(…)) стоит в приватном модуле: публичный код о воркере не знает.
import { createCalc } from '../../lib/calc/client';
import type { SimRow } from '../lib/forecast';
import { simForecast, type SimQuery } from './simCompute';

export const simCalc = createCalc<SimQuery, SimRow[]>({
  spawn: () => new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module', name: 'forecast' }),
  compute: simForecast,
});
