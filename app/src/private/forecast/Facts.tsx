// «Интересные факты о сегодняшних игроках»: сверху юбилеи (всегда), дальше закономерности —
// не больше двух на игрока сверху, «Показать все».
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { name } from '../../lib/players';
import type { RawData } from '../../lib/types';
import { setS, useS } from '../../stores/settings';
import { factSegs, type Fact, type FactsOut, type JubileeFact } from '../lib/forecast';
import css from './Forecast.module.css';

function Card({ D, f }: { D: RawData; f: Fact }) {
  const { t } = useTranslation();
  const big = (f as JubileeFact).big;
  return (
    <div className={css.fact + ' ' + css[f.cls] + (big ? ' ' + css.big : '')} role="listitem" data-fact={f.cls} data-big={big ? '' : undefined}>
      <span className={css.ftag}>{t(f.type)}</span>
      <p>
        {factSegs(f, t).map((s, j) =>
          typeof s === 'string' ? s : s.b ? <b key={j} data-notr>{name(D, s.k)}</b> : <span key={j} data-notr>{name(D, s.k)}</span>,
        )}
      </p>
    </div>
  );
}

export function FcFacts({ D, fx, jb = [] }: { D: RawData; fx: FactsOut | null; jb?: JubileeFact[] }) {
  const { t } = useTranslation();
  const fall = useS('fall');
  const tops = fx ? (fall ? fx.out : fx.out.slice(0, 12)) : [];
  return (
    <Panel title={t('Интересные факты о сегодняшних игроках')} className="full" id="fcfacts">
      {jb.length > 0 && (
        <>
          <p className="mut" style={{ marginTop: -4 }}>
            {t('Сегодня {{count}} юбилей.', { count: jb.length })}
          </p>
          <div className={css.facts} role="list" data-jubilees style={{ marginBottom: 16 }}>
            {jb.map((f, i) => (
              <Card key={i} D={D} f={f} />
            ))}
          </div>
        </>
      )}
      {fx && (
        <>
          <p className="mut" style={jb.length ? undefined : { marginTop: -4 }}>
            {t('Нашёл {{n}} необычных закономерностей. Показываю только то, что вряд ли объясняется случайностью малой выборки; самое неожиданное — сверху.', { n: fx.F.length })}
          </p>
          {fx.F.length ? (
            <>
              <div className={css.facts} role="list" data-facts>
                {tops.map((f, i) => (
                  <Card key={i} D={D} f={f} />
                ))}
              </div>
              {fx.out.length > 12 && (
                <button className="btn ghost sm" id="fall" type="button" style={{ marginTop: 12 }} onClick={() => setS({ fall: !fall })}>
                  {fall ? t('Свернуть') : t('Показать все ({{n}})', { n: fx.out.length })}
                </button>
              )}
            </>
          ) : (
            <div className="empty">{t('Ничего аномального — у всех статистика в пределах обычного разброса.')}</div>
          )}
        </>
      )}
    </Panel>
  );
}
