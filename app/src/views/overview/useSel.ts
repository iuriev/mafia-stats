// Выборка текущего раздела: игры по фильтрам «Источник»/«Период» и выбранный игрок (старый data() + ME).
// Общая для «Обзора», «Рассадки» и «Игр».
import { useRoute } from '../../hooks/useRoute';
import { makeKey } from '../../lib/players';
import { selectGames } from '../../lib/select';
import type { NickCtx, PlayerKey, Selection } from '../../lib/types';
import { useData } from '../../stores/data';
import { useS } from '../../stores/settings';

export interface Sel extends Selection {
  ctx: NickCtx;
  me: PlayerKey;
  meCode: string;
}

/** null, пока нет данных или игрока (оболочка показывает загрузку раньше, так что почти не бывает). */
export function useSel(): Sel | null {
  const { me, meCode } = useRoute();
  const ctx = useData((s) => s.ctx);
  const src = useS('src');
  const per = useS('per');
  if (!ctx || me == null) return null;
  return { ...selectGames(ctx.D, makeKey(ctx), { src, per }, me), ctx, me, meCode };
}
