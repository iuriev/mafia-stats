// Симуляция вечера (fcSim) для «Подготовки к игре» — считается в Web Worker'е (sim.worker.ts): на телефоне это
// сотни миллисекунд. Выборка игр и статистика по ролям — там же, из data.json и правок ников.
// Результат тот же до бита: тот же код и тот же сид (golden-тесты — на fcSim, sim.test.ts — на обёртке).
// Здесь нет ничего про сам Worker: этот модуль импортируют и воркер, и запасной путь в основном потоке (sim.ts).
import { makeKey } from '../../lib/players';
import { selectGames } from '../../lib/select';
import type { NickCtx, PlayerKey, SrcFilter } from '../../lib/types';
import { fcSim, fcStats, type SimRow } from '../lib/forecast';

/** Строка-маркер приватного воркера: scripts/check-site.mjs ищет её в dist/private/ и не должен найти вне его. */
export const SIM_MARKER = 'forecast_sim_worker';

export interface SimQuery {
  src: SrcFilter;
  per: string;
  me: PlayerKey;
  /** Узнанные игроки по порядку списка. */
  keys: PlayerKey[];
  /** Новички (их строки из списка): играют как средний игрок клуба. */
  newbies: string[];
  /** Игр за вечер. */
  fgn: number;
}

export function simForecast(c: NickCtx, q: SimQuery): SimRow[] {
  const { A } = selectGames(c.D, makeKey(c), { src: q.src, per: q.per }, q.me);
  return fcSim(fcStats(A), [...q.keys, ...q.newbies.map(() => null)], q.fgn);
}
