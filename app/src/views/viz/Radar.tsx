// «Профиль ролей»: радар — % побед в каждой роли, выживание 1-й ночи, доп. баллы; серым — средний игрок клуба.
import { useTranslation } from 'react-i18next';
import { useSize } from '../../hooks/useSize';
import { name } from '../../lib/players';
import { clubProfile, profile } from '../../lib/stats/viz';
import type { Game, PlayerKey, RawData } from '../../lib/types';

const AX = ['Мирный', 'Шериф', 'Мафия', 'Дон', 'Выживает 1-ю ночь', 'Доп. баллы'];

export function Radar({ D, A, me, cmp }: { D: RawData; A: Game[]; me: PlayerKey; cmp: PlayerKey | null }) {
  const { t } = useTranslation();
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>();
  let body = null;
  if (W > 0 && H > 0) {
    const cx = W / 2;
    const cy = H / 2 + 6;
    const R = Math.min(W, H) / 2 - 70;
    const ang = (i: number) => -Math.PI / 2 + (i * Math.PI * 2) / AX.length;
    const pt = (i: number, v: number): [number, number] => [cx + R * v * Math.cos(ang(i)), cy + R * v * Math.sin(ang(i))];
    const pts = (v: number[]) => v.map((x, i) => pt(i, x).join(',')).join(' ');
    const club = clubProfile(A);
    const mine = profile(A, me);
    const leg: [string, string][] = [
      ['var(--red)', name(D, me)],
      ...(cmp != null ? [['var(--club)', name(D, cmp)] as [string, string]] : []),
      ['var(--mut)', t('Клуб в среднем')],
    ];
    body = (
      <>
        {[0.25, 0.5, 0.75, 1].map((v) => (
          <polygon key={v} points={AX.map((_, i) => pt(i, v).join(',')).join(' ')} fill="none" stroke="var(--line)" />
        ))}
        {AX.map((a, i) => {
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.16);
          return (
            <g key={a}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--line)" />
              <text x={lx} y={ly + 4} textAnchor="middle" style={{ fontWeight: 700, fill: 'var(--ink)' }}>
                {t(a)}
              </text>
            </g>
          );
        })}
        <text x={cx + 4} y={pt(0, 0.5)[1] + 4} style={{ fontSize: '11px' }}>
          50%
        </text>
        <polygon points={pts(club)} fill="color-mix(in srgb,var(--mut) 18%,transparent)" stroke="var(--mut)" strokeWidth="1.5" />
        {cmp != null && <polygon points={pts(profile(A, cmp))} fill="color-mix(in srgb,var(--club) 18%,transparent)" stroke="var(--club)" strokeWidth="2.5" />}
        <polygon points={pts(mine)} fill="color-mix(in srgb,var(--red) 22%,transparent)" stroke="var(--red)" strokeWidth="3" />
        {mine.map((v, i) => {
          const [x, y] = pt(i, v);
          return (
            <circle key={i} cx={x} cy={y} r="4" fill="var(--red)">
              <title>{`${t(AX[i]!)}: ${i < 5 ? Math.round(v * 100) + '%' : (v * 0.5).toFixed(2)}`}</title>
            </circle>
          );
        })}
        {leg.map(([c, tx], i) => (
          <g key={i}>
            <rect x="12" y={12 + i * 20} width="12" height="12" rx="3" fill={c} />
            <text x="30" y={22 + i * 20} style={{ fill: 'var(--ink)' }}>
              {tx}
            </text>
          </g>
        ))}
      </>
    );
  }
  return (
    <svg id="vz" ref={ref} role="img" aria-label={t('Профиль ролей')}>
      {body}
    </svg>
  );
}
