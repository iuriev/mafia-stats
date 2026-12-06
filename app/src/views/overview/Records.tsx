// «Рекорды и ачивки» игрока: личные рекорды (с отметкой, если это рекорд клуба) и ачивки с уровнями и прогрессом.
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { ACH_LABEL, ANTI, REC_LABEL, recValue } from '../../components/records';
import { fd } from '../../lib/format';
import type { Filters } from '../../lib/select';
import { achievements, allStats, clubRecords, REC_KEYS, type Ach } from '../../lib/stats/records';
import type { Game, NickCtx, PlayerKey } from '../../lib/types';
import { openGameOf } from '../games/focus';
import s from './Records.module.css';

function AchCard({ a }: { a: Ach }) {
  const { t } = useTranslation();
  const once = a.tiers.length === 1 && a.tiers[0] === 1;
  const done = a.next === null;
  const prev = a.got ? a.tiers[a.got - 1]! : 0;
  const prog = done ? 1 : Math.min(1, (a.v - prev) / (a.next! - prev));
  return (
    <div className={s.ach + (a.got ? '' : ' ' + s.locked)} data-ach={a.k}>
      <span className={s.icon} aria-hidden="true">
        {a.got ? '🏅' : '🔒'}
      </span>
      <span className={s.alab}>{t(ACH_LABEL[a.k])}</span>
      {once ? (
        <span className={s.aval}>{a.when ? fd(a.when.date) : t('ещё не было')}</span>
      ) : (
        <>
          <span className={s.tiers}>
            {a.tiers.map((x, i) => (
              <b key={x} className={i < a.got ? s.on : undefined}>
                {x}
              </b>
            ))}
          </span>
          {!done && (
            <span className={s.prog} title={`${a.v} / ${a.next}`}>
              <i style={{ width: Math.round(prog * 100) + '%' }} />
            </span>
          )}
          <span className={s.aval}>{done ? t('все уровни взяты') : `${a.v} / ${a.next}`}</span>
        </>
      )}
    </div>
  );
}

export function MyRecords({ ctx, A, f, me }: { ctx: NickCtx; A: Game[]; f: Filters; me: PlayerKey }) {
  const { t } = useTranslation();
  const st = allStats(A).get(me);
  if (!st) return null;
  const club = new Map(clubRecords(A).map((r) => [r.k, r]));
  return (
    <Panel title="Рекорды и ачивки" className="full">
      <div className={s.wrap}>
        <div className={s.recs}>
          {REC_KEYS.map((k) => {
            const r = st.recs[k];
            if (!r) return null;
            const top = club.get(k)?.who === me;
            return (
              <div className={s.rec} key={k} data-rec={k}>
                <span className={s.lab}>
                  {t(REC_LABEL[k])}
                  {ANTI.has(k) && <span className={s.anti}> {t('(антирекорд)')}</span>}
                </span>
                <span className={s.val}>
                  {recValue(t, k, r.v)}
                  {top && (
                    <span className={s.top} title={t('Рекорд клуба')}>
                      🏆
                    </span>
                  )}
                </span>
                <button type="button" className={s.date} title={t('Открыть игру')} onClick={() => openGameOf(ctx, f, me, r.id)}>
                  {fd(r.date)}
                </button>
              </div>
            );
          })}
        </div>
        <div className={s.achs}>
          {achievements(st).map((a) => (
            <AchCard a={a} key={a.k} />
          ))}
        </div>
      </div>
      <p className="note">{t('🏆 — рекорд клуба. Учитываются фильтры источника и периода. Дата открывает игру.')}</p>
    </Panel>
  );
}
