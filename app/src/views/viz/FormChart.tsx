// «Форма во времени»: скользящий процент побед за последние w игр (в выбранной роли), заливка выше/ниже 50%.
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { fd } from '../../lib/format';
import { formLayout } from '../../lib/stats/viz-layout';
import type { MyGame } from '../../lib/types';

export function FormChart({ M, G, w }: { M: MyGame[]; G: MyGame[]; w: number }) {
  const { t } = useTranslation();
  const uid = useId().replace(/[^\w-]/g, '');
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>();
  let body = null;
  if (W > 0 && H > 0) {
    const F = formLayout(M, G, w, W, H);
    if (!F) {
      body = (
        <text x="20" y="30">
          {t('Мало игр: {{n}}, нужно хотя бы {{w}}', { n: G.length, w })}
        </text>
      );
    } else {
      const { l, r, tp, b, x, y, P } = F;
      const xy = P.map(([d, v]) => [x(d), y(v)] as const);
      const line = xy.map(([a, c]) => a.toFixed(1) + ',' + c.toFixed(1)).join(' ');
      const area = `${xy[0]![0]},${y(0.5)} ${line} ${xy.at(-1)![0]},${y(0.5)}`;
      const r100 = (v: number) => Math.round(v * 100);
      const up = 'cpU' + uid;
      const dn = 'cpD' + uid;
      body = (
        <>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={l} x2={W - r} y1={y(v)} y2={y(v)} stroke={v === 0.5 ? 'var(--mut)' : 'var(--line)'} strokeDasharray={v === 0.5 ? '4 4' : undefined} />
              <text x={l - 6} y={y(v) + 4} textAnchor="end">
                {v * 100}%
              </text>
            </g>
          ))}
          {F.years.map((yy) => (
            <g key={yy}>
              <line x1={x(yy + '-01-01')} x2={x(yy + '-01-01')} y1={tp} y2={H - b} stroke="var(--line)" />
              <text x={x(yy + '-01-01') + 4} y={H - 10}>
                {yy}
              </text>
            </g>
          ))}
          {F.firstDate && (
            <text x={l} y={H - 10}>
              {fd(M[0]!.date)}
            </text>
          )}
          <defs>
            <clipPath id={up}>
              <rect x="0" y="0" width={W} height={y(0.5)} />
            </clipPath>
            <clipPath id={dn}>
              <rect x="0" y={y(0.5)} width={W} height={H} />
            </clipPath>
          </defs>
          <polygon points={area} fill="hsl(140 60% 42% / .35)" clipPath={`url(#${up})`} />
          <polygon points={area} fill="hsl(355 70% 50% / .35)" clipPath={`url(#${dn})`} />
          <polyline points={line} fill="none" stroke="var(--ink)" strokeWidth="2" />
          {F.hover.map(([d, v, i]) => (
            <circle key={i} cx={x(d)} cy={y(v)} r="7" fill="transparent">
              <title>{t('{{d}}: {{p}}% за последние {{w}} игр', { d: fd(d), p: r100(v), w })}</title>
            </circle>
          ))}
          <circle cx={x(F.last[0])} cy={y(F.last[1])} r="5" fill="var(--ink)" />
          <text x={x(F.last[0]) + 8} y={y(F.last[1]) + 4} style={{ fill: 'var(--ink)', fontWeight: 800 }}>
            {r100(F.last[1])}%
          </text>
          <circle cx={x(F.best[0])} cy={y(F.best[1])} r="4" fill="hsl(140 60% 45%)" />
          <text x={x(F.best[0])} y={y(F.best[1]) - 10} textAnchor="middle" style={{ fontSize: '12px', fill: 'var(--ink)' }}>
            {t('пик {{p}}% · {{d}}', { p: r100(F.best[1]), d: fd(F.best[0]) })}
          </text>
          <circle cx={x(F.worst[0])} cy={y(F.worst[1])} r="4" fill="hsl(355 70% 55%)" />
          <text x={x(F.worst[0])} y={y(F.worst[1]) + 20} textAnchor="middle" style={{ fontSize: '12px', fill: 'var(--ink)' }}>
            {t('спад {{p}}% · {{d}}', { p: r100(F.worst[1]), d: fd(F.worst[0]) })}
          </text>
        </>
      );
    }
  }
  return (
    <svg id="vz" ref={ref} role="img" aria-label={t('Форма во времени')}>
      {body}
    </svg>
  );
}
