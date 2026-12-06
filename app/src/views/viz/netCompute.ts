// «Партнёры»: соседи по столу и сводка (partners, netSummary) — считаются в Web Worker'е (net.worker.ts).
// Модуль без Worker: его импортируют и воркер, и запасной путь в основном потоке (net.ts).
// Замер (2026-12-06): обе функции ≈ 0,3 мс на всех играх — выигрыша от воркера здесь нет, он вынесен по плану
// и изолирован (netCompute/net/net.worker), чтобы его можно было вернуть в useMemo одним движением.
import { makeKey } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { netSummary, partners, type NetSummary, type Partner } from '../../lib/stats/viz';
import type { NickCtx, PlayerKey, SrcFilter } from '../../lib/types';

export interface NetQuery {
  src: SrcFilter;
  per: string;
  me: PlayerKey;
}
export interface NetResult {
  L: Partner[];
  N: NetSummary | null;
}

export function netCompute(c: NickCtx, q: NetQuery): NetResult {
  const { M } = selectGames(c.D, makeKey(c), { src: q.src, per: q.per }, q.me);
  return { L: partners(M, q.me), N: netSummary(M, q.me) };
}
