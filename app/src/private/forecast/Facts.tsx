// «Интересные факты о сегодняшних игроках»: не больше двух на игрока сверху, «Показать все».
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { name } from '../../lib/players';
import type { RawData } from '../../lib/types';
import { setS, useS } from '../../stores/settings';
import { factSegs, type FactsOut } from '../lib/forecast';
import css from './Forecast.module.css';

export function FcFacts({ D, fx }: { D: RawData; fx: FactsOut }) {
  const { t } = useTranslation();
  const fall = useS('fall');
  const { F, out } = fx;
  const tops = fall ? out : out.slice(0, 12);
  return (
    <Panel title={t('Интересные факты о сегодняшних игроках')} className="full" id="fcfacts">
      <p className="mut" style={{ marginTop: -4 }}>
        {t('Нашёл {{n}} необычных закономерностей. Показываю только то, что вряд ли объясняется случайностью малой выборки; самое неожиданное — сверху.', { n: F.length })}
      </p>
      {F.length ? (
        <>
          <div className={css.facts} role="list">
            {tops.map((f, i) => (
              <div key={i} className={css.fact + ' ' + css[f.cls]} role="listitem" data-fact={f.cls}>
                <span className={css.ftag}>{t(f.type)}</span>
                <p>
                  {factSegs(f, t).map((s, j) => (typeof s === 'string' ? s : s.b ? <b key={j}>{name(D, s.k)}</b> : <span key={j}>{name(D, s.k)}</span>))}
                </p>
              </div>
            ))}
          </div>
          {out.length > 12 && (
            <button className="btn ghost sm" id="fall" type="button" style={{ marginTop: 12 }} onClick={() => setS({ fall: !fall })}>
              {fall ? t('Свернуть') : t('Показать все ({{n}})', { n: out.length })}
            </button>
          )}
        </>
      ) : (
        <div className="empty">{t('Ничего аномального — у всех статистика в пределах обычного разброса.')}</div>
      )}
    </Panel>
  );
}
