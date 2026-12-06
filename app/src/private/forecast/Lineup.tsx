// «Этот состав за одним столом»: игры, где сидело больше всего сегодняшних игроков, и кто в них как играл.
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { name } from '../../lib/players';
import type { RawData } from '../../lib/types';
import type { Lineup } from '../lib/forecast';
import { rich } from '../lib/rich';
import css from './Forecast.module.css';

const P1 = (x: number) => Math.round(x * 100) + '%';

export function FcLineup({ D, lu }: { D: RawData; lu: Lineup }) {
  const { t } = useTranslation();
  const { ks, L, NL, lv, GG, red, cr, rows } = lu;
  const lvl = (
    <div className={css.lvls}>
      {lv.map(([l, n]) => (
        <span key={l} className={css.lvl + (l === L ? ' ' + css.on : '')} aria-current={l === L ? 'true' : undefined}>
          <b>{n}</b> {l === ks.length ? t('всем составом') : t('≥{{l}} из {{n}}', { l, n: ks.length })}
        </span>
      ))}
    </div>
  );
  const title = t('Этот состав за одним столом');
  if (!GG.length)
    return (
      <Panel title={title} className="full">
        {lvl}
        <p className="mut">{t('Такой компанией ещё не играли.')}</p>
      </Panel>
    );
  const best = rows.filter((r) => r.n >= Math.min(5, NL)),
    b0 = best[0],
    b1 = best.at(-1);
  return (
    <Panel title={title} className="full" id="fcline">
      {lvl}
      <div className="tw">
        <table className={css.fct}>
          <thead>
            <tr>
              <th>{t('Игрок')}</th>
              <th>{t('Игр')}</th>
              <th>{t('Побед')}</th>
              <th>{t('За город')}</th>
              <th>{t('За мафию')}</th>
              <th>
                {t('Против его')}
                <br />
                {t('обычного')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const d = r.avg != null ? r.w / r.n - r.avg : 0;
              const color = r.n < 5 ? 'var(--mut)' : d >= 0.1 ? 'var(--ok)' : d <= -0.1 ? 'var(--red)' : 'var(--mut)';
              return (
                <tr key={String(r.k)}>
                  <td>
                    <b>{name(D, r.k)}</b>
                  </td>
                  <td>{r.n}</td>
                  <td>
                    <b>{P1(r.w / r.n)}</b>{' '}
                    <span className="mut">
                      {r.w}/{r.n}
                    </span>
                  </td>
                  <td>{r.rn ? `${r.rw}/${r.rn}` : '—'}</td>
                  <td>{r.bn ? `${r.bw}/${r.bn}` : '—'}</td>
                  <td style={{ color, fontWeight: 700 }}>{r.avg == null ? '—' : t('{{d}} п.п.', { d: (d >= 0 ? '+' : '') + Math.round(d * 100) })}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="summary">
        <p>
          {L === ks.length
            ? rich(t, 'Ровно этим составом сыграно {{n}} {{w}}.', { n: <b>{NL}</b>, w: t('игр', { count: NL }) })
            : rich(t, 'Всем составом вместе ещё не играли{{lv0}}, поэтому беру игры, где за столом было хотя бы {{L}} сегодняшних игроков: таких {{NL}}.', {
                lv0: lv[0]![1] ? ` (${lv[0]![1]})` : '',
                L: <b>{t('{{a}} из {{b}}', { a: L, b: ks.length })}</b>,
                NL: <b>{NL}</b>,
              })}{' '}
          {t('Город в них выиграл {{p}} (в клубе {{c}}).', { p: P1(red / GG.length), c: P1(cr) })}
        </p>
        {b0 && b1 && b0 !== b1 && (
          <p>
            {rich(t, 'В этой компании лучше всех — {{a}} ({{aw}} из {{an}}), хуже всех — {{b}} ({{bw}} из {{bn}}).', {
              a: <b>{name(D, b0.k)}</b>,
              aw: b0.w,
              an: b0.n,
              b: <b>{name(D, b1.k)}</b>,
              bw: b1.w,
              bn: b1.n,
            })}
          </p>
        )}
        <p className="mut" style={{ margin: 0 }}>
          {t('«Против его обычного» — насколько в этой компании он выигрывает чаще или реже, чем вообще (в процентных пунктах).')}
        </p>
      </div>
    </Panel>
  );
}
