// «Календарь вечеров»: по году — сетка дней (колонка — неделя), цвет — доля побед в этот вечер.
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { fd, pct } from '../../lib/format';
import { calendar, calYear, hue } from '../../lib/stats/viz';
import type { MyGame } from '../../lib/types';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const DAYS = ['пн', '', 'ср', '', 'пт', '', ''];

export function Calendar({ M }: { M: MyGame[] }) {
  const { t } = useTranslation();
  const [ref, { width: W }] = useSize<HTMLDivElement>();
  const { byD, years } = calendar(M);
  const cs = Math.max(8, Math.min(17, Math.floor((W - 36) / 54)));
  const g = 2;
  return (
    <div id="vzc" ref={ref}>
      {W > 0 &&
        (years.length ? (
          years.map((yy) => {
            const Y = calYear(yy, byD);
            const h = 16 + 7 * (cs + g);
            return (
              <div key={yy} style={{ marginBottom: 14 }}>
                <div className="row" style={{ marginBottom: 4 }}>
                  <b>{yy}</b>
                  <span className="mut">
                    {`${t('{{count}} вечеров', { count: Y.ev })} · ${t('{{count}} игр', { count: Y.gg })} · ${t('побед {{p}}', { p: pct(Y.ww, Y.gg) })}`}
                  </span>
                </div>
                <div className="scroll">
                  <svg width={30 + 54 * (cs + g)} height={h} style={{ display: 'block' }} role="img" aria-label={t('Календарь вечеров')}>
                    {Y.months.map((col, mi) => (
                      <text key={'m' + mi} x={30 + col * (cs + g)} y="11" style={{ fontSize: '11px' }}>
                        {t(MONTHS[mi]!)}
                      </text>
                    ))}
                    {DAYS.map((d, i) =>
                      d ? (
                        <text key={'d' + i} x="0" y={16 + i * (cs + g) + cs - 2} style={{ fontSize: '11px' }}>
                          {t(d)}
                        </text>
                      ) : null,
                    )}
                    {Y.cells.map((c) => (
                      <rect
                        key={c.key}
                        x={30 + c.col * (cs + g)}
                        y={16 + c.row * (cs + g)}
                        width={cs}
                        height={cs}
                        rx="3"
                        fill={c.o ? hue(c.o[1] / c.o[0], 9) : 'color-mix(in srgb,var(--ink) 6%,transparent)'}
                      >
                        {c.o && <title>{t('{{d}}: {{count}} побед из {{n}}', { count: c.o[1], d: fd(c.key), n: c.o[0] })}</title>}
                      </rect>
                    ))}
                  </svg>
                </div>
              </div>
            );
          })
        ) : (
          <div className="empty">{t('Нет игр')}</div>
        ))}
    </div>
  );
}
