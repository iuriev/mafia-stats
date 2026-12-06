// Карточка игры: название, дата и итог, места с ролями, ПУ/ЛХ и баллы (старый card()).
import { useTranslation } from 'react-i18next';
import { gameTitle, RoleBadge } from '../../components/bits';
import { fd } from '../../lib/format';
import { name } from '../../lib/players';
import type { Game, PlayerKey, RawData } from '../../lib/types';

const RES = { 1: 'победа города', 2: 'победа мафии', 0: 'ничья' } as const;

export function GameCard({ g, me, D, hl, pos, size }: { g: Game; me: PlayerKey; D: Pick<RawData, 'PL'>; hl?: boolean; pos?: number; size?: number }) {
  const { t } = useTranslation();
  const c = g.win === 1 ? 'var(--red)' : g.win === 2 ? 'var(--blk)' : 'var(--gold)';
  return (
    <article
      className="gc"
      id={'g-' + g.id}
      style={{ borderTopColor: c, outline: hl ? '3px solid var(--red)' : undefined }}
      aria-posinset={pos}
      aria-setsize={size}
    >
      <h3>
        <span>{gameTitle(t, g)}</span>
        <span className="mut">
          {fd(g.date)} · {t(RES[g.win])}
        </span>
      </h3>
      {g.seats.map((s, i) => (
        <div className={'st' + (s.k === me ? ' me' : '')} key={i}>
          <span className="mut">{i + 1}</span>
          <RoleBadge r={s.r} />
          <span>
            {name(D, s.k)}
            {s.fk ? (
              <>
                {' '}
                <span className="fk" title={t('Убит первым')}>
                  {t('ПУ')}
                  {s.bm != null && (
                    <>
                      {' '}
                      {t('· ЛХ')} {s.bm}
                    </>
                  )}
                </span>
              </>
            ) : null}
          </span>
          <span className="p">
            {s.pts != null ? s.pts + ' / ' : ''}
            {s.ex}
          </span>
        </div>
      ))}
    </article>
  );
}
