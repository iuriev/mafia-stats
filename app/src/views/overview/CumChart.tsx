// «Процент побед по ходу игр»: накопительный процент после каждой игры (старый drawCum()).
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { fd } from '../../lib/format';
import { cumChart } from '../../lib/stats/overview';
import type { MyGame } from '../../lib/types';

export function CumChart({ M }: { M: MyGame[] }) {
  const { t } = useTranslation();
  const [ref, { width, height }] = useSize<SVGSVGElement>();
  const c = cumChart(M, width, height);
  return (
    <svg id="cum" ref={ref} role="img" aria-label={t('Процент побед по ходу игр')}>
      {c && (
        <>
          {c.grid.map(({ v, y }) => (
            <g key={v}>
              <line x1={c.l} x2={c.W - c.r} y1={y} y2={y} stroke={v === 0.5 ? 'var(--mut)' : 'var(--line)'} strokeDasharray={v === 0.5 ? '4 4' : undefined} />
              <text x={c.l - 6} y={y + 4} textAnchor="end">
                {v * 100}%
              </text>
            </g>
          ))}
          <polygon points={c.area} fill="color-mix(in srgb,var(--red) 12%,transparent)" />
          <polyline points={c.points} fill="none" stroke="var(--red)" strokeWidth="2.5" />
          <circle cx={c.last.x} cy={c.last.y} r="4" fill="var(--red)" />
          <text x={c.l} y={c.H - 6}>
            {fd(M[0]!.date)}
          </text>
          <text x={c.W - c.r} y={c.H - 6} textAnchor="end">
            {fd(M[M.length - 1]!.date)} · {c.last.pct}%
          </text>
        </>
      )}
    </svg>
  );
}
