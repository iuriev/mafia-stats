// Переход к карточке игры из другого раздела (старый клик по [data-g] в «Вечер за вечером»):
// раздел «Игры» загружается лениво, поэтому id запоминается в сторе useUi (focusGame), а раздел прокручивает
// к карточке после отрисовки.
import { navigate } from '../../hooks/useRoute';
import { code, makeKey } from '../../lib/players';
import { selectGames, type Filters } from '../../lib/select';
import { glimFor } from '../../lib/stats/games';
import type { NickCtx, PlayerKey } from '../../lib/types';
import { setS } from '../../stores/settings';
import { useUi } from '../../stores/ui';

export function focusGameLater(id: string): void {
  useUi.setState({ focusGame: id });
}
/** Забрать id игры, к которой надо прокрутить (один раз). */
export function takeFocusGame(): string | null {
  const id = useUi.getState().focusGame;
  if (id !== null) useUi.setState({ focusGame: null });
  return id;
}

/** Открыть игру id в «Играх» игрока who (из другого раздела): лимит списка так, чтобы карточка была видна. */
export function openGameOf(ctx: NickCtx, f: Pick<Filters, 'src' | 'per'>, who: PlayerKey, id: string): void {
  const { M } = selectGames(ctx.D, makeKey(ctx), f, who);
  setS({ gall: false, gr: '0', gres: '', gpl: '', glim: glimFor(M, id) });
  focusGameLater(id);
  navigate('games-' + code(ctx.D, who));
}
