// «Карта: с ним и против»: X — мой % побед в одной команде с игроком, Y — против него; красные линии — мой средний.
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { name } from '../../lib/players';
import { QC, scatterLayout, type Quad } from '../../lib/stats/viz-layout';
import type { Partner } from '../../lib/stats/viz';
import type { RawData } from '../../lib/types';
import { partnerTip } from './tip';
import css from './Viz.module.css';

interface Props {
  D: RawData;
  L: Partner[];
  /** Мой средний процент побед (доля). */
  AV: number;
  vmin: number;
  vsel: string | null;
  onPick: (k: string) => void;
}

export function NetScatter({ D, L, AV, vmin, vsel, onPick }: Props) {
  const { t } = useTranslation();
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>();
  let body = null;
  if (W > 0 && H > 0) {
    const S = scatterLayout(L, AV, W, H, vmin, (k) => name(D, k).length);
    if (!S) {
      body = (
        <text x="20" y="30">
          {t('Мало данных — уменьши «минимум игр»')}
        </text>
      );
    } else {
      const { NAR, x, y, x0, x1, y0, y1 } = S;
      const AVp = Math.round(AV * 100);
      const ql: [Quad, number, number, 'start' | 'end', string][] = NAR
        ? [
            ['tr', x(x1) - 6, y(y1) + 14, 'end', t('с ним ↑ · против ↑')],
            ['tl', x(x0) + 6, y(y1) + 14, 'start', t('с ним ↓ · против ↑')],
            ['br', x(x1) - 6, y(y0) - 8, 'end', t('с ним ↑ · против ↓')],
            ['bl', x(x0) + 6, y(y0) - 8, 'start', t('с ним ↓ · против ↓')],
          ]
        : [
            ['tr', x(x1) - 8, y(y1) + 16, 'end', t('Вместе выше {{p}}% · против него тоже выше', { p: AVp })],
            ['tl', x(x0) + 8, y(y1) + 16, 'start', t('Вместе ниже {{p}}% · против него выше', { p: AVp })],
            ['br', x(x1) - 8, y(y0) - 10, 'end', t('Вместе выше {{p}}% · против него ниже', { p: AVp })],
            ['bl', x(x0) + 8, y(y0) - 10, 'start', t('Ниже {{p}}% и вместе, и против', { p: AVp })],
          ];
      const badge = { fill: '#fff', fontWeight: 800 } as const;
      body = (
        <>
          {/* Пока график ещё не получил свою высоту (SVG 300×150), шкала Y переворачивается — размеры не меньше 0. */}
          <rect x={x(AV)} y={y(y1)} width={Math.max(0, x(x1) - x(AV))} height={Math.max(0, y(AV) - y(y1))} fill="hsl(140 60% 45% / .07)" />
          <rect x={x(x0)} y={y(AV)} width={Math.max(0, x(AV) - x(x0))} height={Math.max(0, y(y0) - y(AV))} fill="hsl(355 70% 50% / .07)" />
          {S.xTicks.map((v, i) => (
            <g key={'x' + i}>
              <line x1={x(v)} x2={x(v)} y1={y(y0)} y2={y(y1)} stroke="var(--line)" />
              {!(NAR && Math.abs(x(v) - x(AV)) < 36) && (
                <text x={x(v)} y={y(y0) + 18} textAnchor="middle">
                  {Math.round(v * 100)}%
                </text>
              )}
            </g>
          ))}
          {S.yTicks.map((v, i) => (
            <g key={'y' + i}>
              <line x1={x(x0)} x2={x(x1)} y1={y(v)} y2={y(v)} stroke="var(--line)" />
              {!(NAR && Math.abs(y(v) - y(AV)) < 16) && (
                <text x={x(x0) - 8} y={y(v) + 4} textAnchor="end">
                  {Math.round(v * 100)}%
                </text>
              )}
            </g>
          ))}
          <line x1={x(0.5)} x2={x(0.5)} y1={y(y0)} y2={y(y1)} stroke="var(--mut)" strokeDasharray="2 5" strokeOpacity=".6" />
          <line x1={x(x0)} x2={x(x1)} y1={y(0.5)} y2={y(0.5)} stroke="var(--mut)" strokeDasharray="2 5" strokeOpacity=".6" />
          <line x1={x(AV)} x2={x(AV)} y1={y(y0)} y2={y(y1)} stroke="var(--red)" strokeWidth="2.5" />
          <line x1={x(x0)} x2={x(x1)} y1={y(AV)} y2={y(AV)} stroke="var(--red)" strokeWidth="2.5" />
          {NAR ? (
            <>
              <g>
                <rect x={x(AV) - 20} y={y(y0) + 5} width="40" height="19" rx="9.5" fill="var(--red)" />
                <text x={x(AV)} y={y(y0) + 18.5} textAnchor="middle" style={{ ...badge, fontSize: '12px' }}>
                  {AVp}%
                </text>
              </g>
              <g>
                <rect x={x(x0) - 44} y={y(AV) - 9.5} width="40" height="19" rx="9.5" fill="var(--red)" />
                <text x={x(x0) - 24} y={y(AV) + 4} textAnchor="middle" style={{ ...badge, fontSize: '12px' }}>
                  {AVp}%
                </text>
              </g>
              <text x={x(x1)} y={y(y0) + 40} textAnchor="end" style={{ fontSize: '11px', fill: 'var(--red)', fontWeight: 700 }}>
                {t('красное — мой средний {{p}}%', { p: AVp })}
              </text>
            </>
          ) : (
            <>
              <g>
                <rect x={x(AV) - 58} y={y(y0) + 24} width="116" height="22" rx="11" fill="var(--red)" />
                <text x={x(AV)} y={y(y0) + 39} textAnchor="middle" style={{ ...badge, fontSize: '12.5px' }}>
                  {t('мой средний {{p}}%', { p: AVp })}
                </text>
              </g>
              <g>
                <rect x={x(x1) - 120} y={y(AV) - 34} width="116" height="22" rx="11" fill="var(--red)" />
                <text x={x(x1) - 62} y={y(AV) - 19} textAnchor="middle" style={{ ...badge, fontSize: '12.5px' }}>
                  {t('мой средний {{p}}%', { p: AVp })}
                </text>
              </g>
            </>
          )}
          <text x={(x(x0) + x(x1)) / 2} y={H - 8} textAnchor="middle" style={{ fill: 'var(--ink)', fontWeight: 700, fontSize: (NAR ? 12 : 14) + 'px' }}>
            {NAR ? t('% побед, когда мы в ОДНОЙ команде →') : t('мой % побед, когда мы в ОДНОЙ команде →')}
          </text>
          <text
            transform={`translate(${NAR ? 11 : 16},${(y(y0) + y(y1)) / 2}) rotate(-90)`}
            textAnchor="middle"
            style={{ fill: 'var(--ink)', fontWeight: 700 }}
          >
            {t('мой % побед, когда мы в РАЗНЫХ командах →')}
          </text>
          {ql.map(([q, a, c, an, tx]) => (
            <text key={q} x={a} y={c} textAnchor={an} style={{ fontSize: (NAR ? 11 : 13) + 'px', fontWeight: 800, fill: QC[q] }}>
              {tx}
            </text>
          ))}
          {S.pts.map((o) => {
            const sel = String(o.k) === vsel;
            return (
              // biome-ignore lint/a11y/useSemanticElements: внутри <svg> нет <button>, кружок — <g role="button">
              <g
                key={String(o.k)}
                data-nk={String(o.k)}
                className="dot"
                role="button"
                tabIndex={0}
                aria-label={name(D, o.k)}
                aria-pressed={sel}
                style={{ cursor: 'pointer' }}
                onClick={() => onPick(String(o.k))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPick(String(o.k));
                  }
                }}
              >
                <circle
                  cx={o.px}
                  cy={o.py}
                  r={o.r}
                  fill={QC[o.q]}
                  fillOpacity={sel ? 0.95 : 0.55}
                  stroke={sel ? 'var(--ink)' : QC[o.q]}
                  strokeWidth={sel ? 3.5 : 2}
                >
                  <title>{partnerTip(t, D, o)}</title>
                </circle>
              </g>
            );
          })}
          {S.labels.map((lb) => (
            <text
              key={String(lb.k)}
              x={lb.x}
              y={lb.y}
              className={css.lbl}
              style={{ fontSize: (NAR ? 11.5 : 12.5) + 'px', fill: 'var(--ink)', pointerEvents: 'none' }}
            >
              {name(D, lb.k)}
            </text>
          ))}
        </>
      );
    }
  }
  return (
    <svg id="vz" ref={ref} aria-label={t('Партнёры')}>
      {body}
    </svg>
  );
}
