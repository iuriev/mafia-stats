// «Рекорды клуба»: лучший личный рекорд по каждой метрике, держатель и игра, где он достигнут.
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { ANTI, REC_LABEL, recValue } from '../../components/records';
import { fd } from '../../lib/format';
import { isF, name } from '../../lib/players';
import type { Filters } from '../../lib/select';
import { clubRecords } from '../../lib/stats/records';
import type { Game, NickCtx, PlayerKey } from '../../lib/types';
import { openGameOf } from '../games/focus';
import s from './Records.module.css';

export function ClubRecords({ ctx, A, f, onPlayer }: { ctx: NickCtx; A: Game[]; f: Filters; onPlayer: (k: PlayerKey) => void }) {
  const { t } = useTranslation();
  const recs = clubRecords(A);
  if (!recs.length) return null;
  return (
    <Panel title="Рекорды клуба" className="full" id="sec-rec">
      <div className={s.list}>
        {recs.map((r) => (
          <div className={s.rec} key={r.k} data-rec={r.k}>
            <span className={s.lab}>
              {t(REC_LABEL[r.k])}
              {ANTI.has(r.k) && <span className={s.anti}> {t('(антирекорд)')}</span>}
            </span>
            <span className={s.val}>{recValue(t, r.k, r.v)}</span>
            <span className={s.who}>
              <button type="button" className={s.link} onClick={() => onPlayer(r.who)}>
                {name(ctx.D, r.who)}
              </button>
              {isF(r.who) && <span className="src">fiim</span>}
              <button type="button" className={s.date} title={t('Открыть игру')} onClick={() => openGameOf(ctx, f, r.who, r.id)}>
                {fd(r.date)}
              </button>
            </span>
          </div>
        ))}
      </div>
      <p className="note">{t('Учитываются фильтры источника и периода. При равенстве рекорд за тем, кто установил его раньше. Дата открывает игру.')}</p>
    </Panel>
  );
}
