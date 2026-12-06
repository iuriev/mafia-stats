// Клиент воркера «Партнёров» (публичный: собирается в dist/assets/).
import { createCalc } from '../../lib/calc/client';
import { netCompute, type NetQuery, type NetResult } from './netCompute';

export const netCalc = createCalc<NetQuery, NetResult>({
  spawn: () => new Worker(new URL('./net.worker.ts', import.meta.url), { type: 'module', name: 'viz' }),
  compute: netCompute,
});
