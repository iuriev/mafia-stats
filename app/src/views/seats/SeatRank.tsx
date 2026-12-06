// «На каком месте мне лучше играть»: отклонение процента побед на месте от моего среднего (старый seatRank()).
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { seatRank, seatRankView, seatTag, type RankRow, type SeatTag } from '../../lib/stats/seats';
import type { MyGame } from '../../lib/types';
import css from './Seats.module.css';

const TAG: Record<SeatTag, [string, string]> = {
  few: ['t-none', 'мало игр'],
  good: ['t-exact', 'садиться'],
  bad: ['t-manual', 'избегать'],
  usual: ['t-none', 'как обычно'],
};

export function SeatRank({ M }: { M: MyGame[] }) {
  const { t } = useTranslation();
  const sr = seatRank(M);
  if (!sr) return null;
  const { sorted, span, good, bad } = seatRankView(sr);
  const lst = (a: RankRow[]) =>
    a.map((r, i) => (
      <Fragment key={r.s}>
        {i > 0 && ', '}
        <b>{r.s}</b> ({Math.round(r.p * 100)}%, {t('{{count}} игр', { count: r.n })})
      </Fragment>
    ));
  return (
    <Panel title="На каком месте мне лучше играть" className="full">
      <div className={css.srs}>
        {sorted.map((r) => {
          const w = (Math.abs(r.d) / span) * 50;
          const pos = r.d >= 0;
          const [cls, lab] = TAG[seatTag(r)];
          return (
            <div className={css.sr} key={r.s} data-seat={r.s}>
              <span className={css['sr-s']}>
                {t('Место')} {r.s}
              </span>
              <span className={css['sr-t']}>
                <span className={css['sr-mid']}></span>
                <span
                  className={css['sr-f']}
                  style={{
                    ...(pos ? { left: '50%', background: 'hsl(140 55% 42%)' } : { right: '50%', background: 'hsl(355 65% 52%)' }),
                    width: w + '%',
                    opacity: r.n < 10 ? 0.4 : 1,
                  }}
                ></span>
              </span>
              <span className={css['sr-v']}>
                <b>{Math.round(r.p * 100)}%</b>{' '}
                <span className="mut">
                  {r.w}/{r.n}
                </span>
              </span>
              <span>
                <span className={'tag ' + cls}>{t(lab)}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div className="summary">
        <p>
          {t('Мой средний процент побед —')} <b>{Math.round(sr.AV * 100)}%</b>
          {t(
            '. Полоса показывает, насколько на каждом месте я выигрываю чаще (вправо, зелёным) или реже (влево, красным), чем обычно. Места отсортированы от лучшего к худшему.',
          )}
        </p>
        {good.length > 0 && (
          <p>
            <b>{t('Лучше садиться:')}</b> {lst(good)}.
          </p>
        )}
        {bad.length > 0 && (
          <p>
            <b>{t('Лучше не садиться:')}</b> {lst(bad)}.
          </p>
        )}
        {!good.length && !bad.length && <p>{t('Ни одно место заметно не выделяется — разница укладывается в обычный разброс.')}</p>}
        <p className="mut" style={{ margin: 0 }}>
          {t(
            '«Садиться» и «избегать» ставятся, только когда отклонение больше обычного разброса для такого числа игр, а мест меньше чем с 10 играми это не касается (они бледные). Место за столом часто выпадает жребием — это подсказка на случай, когда выбор есть.',
          )}
        </p>
      </div>
    </Panel>
  );
}
