// «Круг соседей»: 40 самых частых соседей; размер — игр вместе, цвет — мой % побед в одной команде с ним.
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { pct } from '../../lib/format';
import { name } from '../../lib/players';
import { hue, type Partner } from '../../lib/stats/viz';
import { bubbleLayout } from '../../lib/stats/viz-layout';
import type { RawData } from '../../lib/types';
import { partnerTip } from './tip';

interface Props {
  D: RawData;
  L: Partner[];
  vsel: string | null;
  onPick: (k: string) => void;
}

export function NetBubbles({ D, L, vsel, onPick }: Props) {
  const { t } = useTranslation();
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>();
  // 300 шагов «физики» — только при смене данных или размера, не на каждый выбор точки.
  const B = useMemo(() => (W > 0 && H > 0 ? bubbleLayout(L, W, H) : []), [L, W, H]);
  return (
    <svg id="vz" ref={ref} aria-label={t('Партнёры')}>
      {B.map((b) => {
        const p = b.sn ? b.sw / b.sn : 0;
        const big = b.r >= 24;
        const nmx = name(D, b.k);
        const short = nmx.length > Math.floor(b.r / 4) ? nmx.slice(0, Math.max(3, Math.floor(b.r / 4))) + '…' : nmx;
        const sel = String(b.k) === vsel;
        return (
          // biome-ignore lint/a11y/useSemanticElements: внутри <svg> нет <button>, кружок — <g role="button">
          <g
            key={String(b.k)}
            data-nk={String(b.k)}
            role="button"
            tabIndex={0}
            aria-label={nmx}
            aria-pressed={sel}
            style={{ cursor: 'pointer' }}
            onClick={() => onPick(String(b.k))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick(String(b.k));
              }
            }}
          >
            <circle cx={b.x} cy={b.y} r={b.r} fill={hue(p, b.sn, 3)} stroke={sel ? 'var(--ink)' : 'var(--bg)'} strokeWidth={sel ? 4 : 2}>
              <title>{partnerTip(t, D, b)}</title>
            </circle>
            {big ? (
              <>
                <text
                  x={b.x}
                  y={b.y - 2}
                  textAnchor="middle"
                  style={{ fontSize: Math.min(14, b.r / 3.2) + 'px', fontWeight: 700, fill: '#fff', pointerEvents: 'none' }}
                >
                  {short}
                </text>
                <text x={b.x} y={b.y + 14} textAnchor="middle" style={{ fontSize: '12px', fill: '#fff', opacity: 0.85, pointerEvents: 'none' }}>
                  {pct(b.sw, b.sn)}
                </text>
              </>
            ) : (
              <text
                x={b.x}
                y={b.y + 3.5}
                textAnchor="middle"
                style={{ fontSize: (b.r < 14 ? 9 : 10) + 'px', fontWeight: 700, fill: '#fff', pointerEvents: 'none' }}
              >
                {nmx.slice(0, b.r < 14 ? 3 : 5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
