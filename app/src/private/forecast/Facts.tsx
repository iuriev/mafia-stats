// «Интересные факты о сегодняшних игроках»: сверху юбилеи (всегда), дальше закономерности —
// не больше двух на игрока сверху, «Показать все». У каждой карточки «×» — скрыть до перезагрузки страницы
// (чтобы факт, висящий несколько туров, не попадал в скриншот); ничего не сохраняется.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { name } from '../../lib/players';
import type { RawData } from '../../lib/types';
import { setS, useS } from '../../stores/settings';
import { factSegs, type Fact, type FactsOut, type JubileeFact } from '../lib/forecast';
import css from './Forecast.module.css';

/** Устойчивый ключ факта (не индекс: список меняется при «Показать все» и скрытии). */
const fid = (f: Fact) => `${f.cls}|${String(f.k)}|${f.tpl}|${JSON.stringify(f.v)}`;

function Card({ D, f, onHide }: { D: RawData; f: Fact; onHide: () => void }) {
  const { t } = useTranslation();
  const big = (f as JubileeFact).big;
  return (
    <div className={css.fact + ' ' + css[f.cls] + (big ? ' ' + css.big : '')} role="listitem" data-fact={f.cls} data-big={big ? '' : undefined}>
      <span className={css.ftag}>{t(f.type)}</span>
      <p>
        {factSegs(f, t).map((s, j) =>
          typeof s === 'string' ? (
            s
          ) : s.b ? (
            <b key={j} data-notr>
              {name(D, s.k)}
            </b>
          ) : (
            <span key={j} data-notr>
              {name(D, s.k)}
            </span>
          ),
        )}
      </p>
      <button type="button" className={css.fhide} title={t('Скрыть')} aria-label={t('Скрыть')} onClick={onHide}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}

export function FcFacts({ D, fx, jb = [] }: { D: RawData; fx: FactsOut | null; jb?: JubileeFact[] }) {
  const { t } = useTranslation();
  const fall = useS('fall');
  // скрытые карточки — только в памяти: после перезагрузки снова видны все
  const [hid, setHid] = useState<ReadonlySet<string>>(() => new Set());
  const hide = (f: Fact) => setHid((h) => new Set(h).add(fid(f)));
  const shown = (f: Fact) => !hid.has(fid(f));
  const jbs = jb.filter(shown);
  const out = fx ? fx.out.filter(shown) : [];
  const tops = fall ? out : out.slice(0, 12);
  // все закономерности скрыты — без счётчика и без «Ничего аномального»
  const allHidden = !!fx && fx.F.length > 0 && !out.length;
  if (!jbs.length && (!fx || allHidden)) return null;
  return (
    <Panel title={t('Интересные факты о сегодняшних игроках')} className="full" id="fcfacts">
      {jbs.length > 0 && (
        <>
          <p className="mut" style={{ marginTop: -4 }}>
            {t('Сегодня {{count}} юбилей.', { count: jbs.length })}
          </p>
          <div className={css.facts} role="list" data-jubilees style={{ marginBottom: 16 }}>
            {jbs.map((f) => (
              <Card key={fid(f)} D={D} f={f} onHide={() => hide(f)} />
            ))}
          </div>
        </>
      )}
      {fx && !allHidden && (
        <>
          <p className="mut" style={jbs.length ? undefined : { marginTop: -4 }}>
            {t('Нашёл {{n}} необычных закономерностей. Показываю только то, что вряд ли объясняется случайностью малой выборки; самое неожиданное — сверху.', {
              n: fx.F.length - (fx.out.length - out.length),
            })}
          </p>
          {fx.F.length ? (
            <>
              <div className={css.facts} role="list" data-facts>
                {tops.map((f) => (
                  <Card key={fid(f)} D={D} f={f} onHide={() => hide(f)} />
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
        </>
      )}
    </Panel>
  );
}
