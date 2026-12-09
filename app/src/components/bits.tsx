// Мелкие общие элементы разделов: полоса, значок роли, название игры.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RL, RN } from '../lib/format';
import type { Game, Role } from '../lib/types';

/** Горизонтальная полоса (как bar() в старом коде). */
export function Bar({ name, v, max, txt, cls = '', best = false }: { name: ReactNode; v: number; max: number; txt: ReactNode; cls?: string; best?: boolean }) {
  return (
    <div className={best ? 'bar best' : 'bar'} data-best={best ? '' : undefined}>
      <span className="nm">{name}</span>
      <span className="t">
        <span className={'f ' + cls} style={{ width: (max ? Math.max(2, (v * 100) / max) : 0) + '%' }}></span>
      </span>
      <span className="v">{txt}</span>
    </div>
  );
}

/** Значок роли: буква в цветном кружке, полное название в подсказке. */
export function RoleBadge({ r }: { r: Role }) {
  const { t } = useTranslation();
  return (
    <span className={'badge b' + r} title={t(RN[r])}>
      {RL[r]}
    </span>
  );
}

/** Название игры: «fiim · игра N», «emotion · турнир» / «emotion · вечер» (без номера — иначе на 390 px заголовок
 *  переносится и карточка выше остальных), «Турнир · игра N», «imafia · игра #N». */
export function gameTitle(t: (k: string) => string, g: Pick<Game, 'src' | 'kind' | 'no'>): string {
  if (g.src === 'f') return `${t('fiim · игра')} ${g.no}`;
  if (g.src === 'e') return t(g.kind === 't' ? 'emotion · турнир' : 'emotion · вечер');
  if (g.kind === 't') return `${t('Турнир · игра')} ${g.no}`;
  return `${t('imafia · игра #')}${g.no}`;
}
export function GameTitle({ g }: { g: Pick<Game, 'src' | 'kind' | 'no'> }) {
  const { t } = useTranslation();
  return <>{gameTitle(t, g)}</>;
}
