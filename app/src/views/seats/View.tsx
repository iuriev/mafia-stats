// «Рассадка»: процент побед, частота и первая жертва по месту за столом, город/мафия, место × роль,
// «На каком месте мне лучше играть» (старые seats() и seatRank()).
import { useTranslation } from 'react-i18next';
import { Bar } from '../../components/bits';
import { ClipBars, ClipTable } from '../../components/Clip';
import { Panel } from '../../components/Panel';
import { pct, RN } from '../../lib/format';
import { atSeat, bestIdx, heatBg, ROLES, seatRows, wn } from '../../lib/stats/seats';
import type { MyGame } from '../../lib/types';
import { useSel } from '../overview/useSel';
import { SeatRank } from './SeatRank';
import css from './Seats.module.css';

/** Ячейка «Я в городе / Я в мафии»: полоса и процент. */
function TeamCell({ list, color, best }: { list: MyGame[]; color: string; best: boolean }) {
  const { n, w } = wn(list);
  if (!n) return <span className={css['tm-c'] + ' mut'}>—</span>;
  return (
    <span className={css['tm-c'] + (best ? ' ' + css.best : '')} data-best={best ? '' : undefined}>
      <span className={css['tm-t']}>
        <span style={{ width: (w * 100) / n + '%', background: best ? 'var(--ok)' : color }}></span>
      </span>
      <span className={css['tm-v']}>
        <b>{pct(w, n)}</b>{' '}
        <span className="mut">
          {w}/{n}
        </span>
      </span>
    </span>
  );
}

/** Клетка тепловой карты; у «Все роли» класс allr вместо mut (как в старом replace('<td','<td class="allr"')). */
function HeatCell({ list, all }: { list: MyGame[]; all?: boolean }) {
  const { n, w } = wn(list);
  if (!n) return <td className={all ? css.allr : 'mut'}>—</td>;
  const bg = heatBg(w, n);
  return (
    <td className={all ? css.allr : undefined} style={{ background: bg ?? 'transparent' }}>
      <b>{pct(w, n)}</b>{' '}
      <span className="mut">
        {w}/{n}
      </span>
    </td>
  );
}

export default function Seats() {
  const { t } = useTranslation();
  const sel = useSel();
  if (!sel) return null;
  const { M } = sel;
  const r = seatRows(M);
  const mx = Math.max(1, ...r.map((x) => x.n));
  const mk = Math.max(1, ...r.map((x) => x.k));
  const seat = (s: number) => `${t('Место')} ${s}`;
  // лучшие места по проценту побед — зелёным
  const best = bestIdx(r);
  const at = r.map((x) => atSeat(M, x.s));
  const city = at.map((a) => wn(a.filter((g) => g.role < 3)));
  const maf = at.map((a) => wn(a.filter((g) => g.role >= 3)));
  const bestC = bestIdx(city),
    bestM = bestIdx(maf);
  return (
    <div className="grid">
      <Panel title="Мой процент побед по месту">
        <ClipBars>
          {r.map((x, i) => (
            <Bar key={x.s} name={seat(x.s)} v={x.n ? x.w / x.n : 0} max={1} txt={x.n ? `${pct(x.w, x.n)} · ${x.w}/${x.n}` : '—'} best={best.has(i)} />
          ))}
        </ClipBars>
        <p className="note">{t('Зелёным — три лучших места по проценту побед (места меньше чем с 5 играми не в счёт).')}</p>
      </Panel>
      <Panel title="Сколько раз я сидел на месте">
        <ClipBars>
          {r.map((x) => (
            <Bar key={x.s} name={seat(x.s)} v={x.n} max={mx} txt={`${x.n} · ч ${x.b} · ш ${x.sh}`} cls="k" />
          ))}
        </ClipBars>
        <p className="note">{t('ч — чёрная карта, ш — шериф.')}</p>
      </Panel>
      <Panel title="Меня убили первым, по месту">
        <ClipBars>
          {r.map((x) => (
            <Bar key={x.s} name={seat(x.s)} v={x.k} max={mk} txt={`${x.k} ${t('из')} ${x.n}`} />
          ))}
        </ClipBars>
      </Panel>
      <Panel title="Мои победы по месту: за город и за мафию">
        <div className={css.tm}>
          <div className={css['tm-h']}>
            <span></span>
            <span>{t('Я в городе')}</span>
            <span>{t('Я в мафии')}</span>
          </div>
          {r.map((x, i) => {
            const a = at[i]!;
            return (
              <div className={css['tm-r']} key={x.s}>
                <span className={css['tm-s']}>{seat(x.s)}</span>
                <TeamCell list={a.filter((g) => g.role < 3)} color="var(--red)" best={bestC.has(i)} />
                <TeamCell list={a.filter((g) => g.role >= 3)} color="var(--blk)" best={bestM.has(i)} />
              </div>
            );
          })}
        </div>
        <p className="note">
          {t('«Я в городе» — мирный или шериф, «Я в мафии» — мафия или дон. Процент — как часто я выигрывал на этом месте за эту команду.')}
        </p>
      </Panel>
      <Panel title="Мой процент побед по месту и роли" className="full">
        <ClipTable rows={r.length} className={css.heat}>
          <thead>
            <tr>
              <th>{t('Место')}</th>
              <th>{t('Все роли')}</th>
              {ROLES.map((rr) => (
                <th key={rr}>{t(RN[rr])}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.map((x) => {
              const a = atSeat(M, x.s);
              return (
                <tr key={x.s}>
                  <td>{seat(x.s)}</td>
                  <HeatCell list={a} all />
                  {ROLES.map((rr) => (
                    <HeatCell key={rr} list={a.filter((g) => g.role === rr)} />
                  ))}
                </tr>
              );
            })}
          </tbody>
        </ClipTable>
        <p className="note">
          {t(
            'Зелёный — выигрываю чаще, чем проигрываю, красный — наоборот; чем ярче, тем сильнее отклонение от 50%. Клетки меньше чем с 3 играми не подкрашены.',
          )}
        </p>
      </Panel>
      <SeatRank M={M} />
    </div>
  );
}
