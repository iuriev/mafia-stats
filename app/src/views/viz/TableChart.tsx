// «Игровой стол»: 10 секторов по местам; цвет — % побед или «убит первым», толщина — сколько раз сидел.
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { pct } from '../../lib/format';
import { hue, seatShare, tableRows, wedge } from '../../lib/stats/viz';
import type { MyGame } from '../../lib/types';

export function TableChart({ M, vr, vm }: { M: MyGame[]; vr: number; vm: string }) {
  const { t } = useTranslation();
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>();
  const fk = vm === 'fk';
  let body = null;
  if (W > 0 && H > 0) {
    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) / 2 - 56;
    const rows = tableRows(M, vr);
    const mx = Math.max(1, ...rows.map((r) => r.n));
    const tot = rows.reduce((a, r) => a + r.n, 0);
    const tw = rows.reduce((a, r) => a + r.w, 0);
    const tk = rows.reduce((a, r) => a + r.k, 0);
    const step = (Math.PI * 2) / 10;
    body = (
      <>
        <ellipse cx={cx} cy={cy} rx={R * 0.55} ry={R * 0.55} fill="color-mix(in srgb,var(--ink) 5%,transparent)" stroke="var(--line)" />
        <text x={cx} y={cy - 6} textAnchor="middle" style={{ fontSize: Math.max(22, R * 0.18) + 'px', fontWeight: 800, fill: 'var(--ink)' }}>
          {fk ? pct(tk, tot) : pct(tw, tot)}
        </text>
        <text x={cx} y={cy + 18} textAnchor="middle">
          {`${fk ? t('убит первым') : t('побед')} · ${t('{{count}} игр', { count: tot })}`}
        </text>
        {rows.map((r, i) => {
          const a0 = -Math.PI / 2 + i * step + 0.03;
          const a1 = a0 + step - 0.06;
          const thick = R * 0.18 + R * 0.27 * (r.n / mx);
          const r0 = R * 0.6;
          const r1 = r0 + thick;
          const col = hue(seatShare(r, vm), r.n);
          const am = (a0 + a1) / 2;
          const lx = cx + (r1 + 22) * Math.cos(am);
          const ly = cy + (r1 + 22) * Math.sin(am);
          const sx = cx + (r0 + thick / 2) * Math.cos(am);
          const sy = cy + (r0 + thick / 2) * Math.sin(am);
          const hit = fk ? r.k : r.w;
          const val = `${hit}/${r.n}`;
          const tip = t(fk ? 'Место {{n}}: убит первым {{v}}' : 'Место {{n}}: побед {{v}}', { n: i + 1, v: val }) + (r.n ? ' (' + pct(hit, r.n) + ')' : '');
          return (
            <g key={i}>
              <path d={wedge(cx, cy, r0, r1, a0, a1)} fill={col} stroke="var(--bg)" strokeWidth="2">
                <title>{tip}</title>
              </path>
              <text x={sx} y={sy + 5} textAnchor="middle" style={{ fontSize: '15px', fontWeight: 800, fill: '#fff', stroke: 'none' }}>
                {i + 1}
              </text>
              <text x={lx} y={ly + 4} textAnchor="middle" style={{ fontWeight: 700, fill: 'var(--ink)' }}>
                {r.n ? pct(hit, r.n) : '—'}
              </text>
              <text x={lx} y={ly + 19} textAnchor="middle" style={{ fontSize: '12px' }}>
                {val}
              </text>
            </g>
          );
        })}
      </>
    );
  }
  return (
    <svg id="vz" ref={ref} role="img" aria-label={t('Игровой стол')}>
      {body}
    </svg>
  );
}
