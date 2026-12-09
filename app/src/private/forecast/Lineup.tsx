// «Этот состав за одним столом»: игры, где сидело больше всего сегодняшних игроков, и кто в них как играл.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { fd } from '../../lib/format';
import { name } from '../../lib/players';
import type { RawData } from '../../lib/types';
import type { Lineup, LineupEvening } from '../lib/forecast';
import { rich } from '../lib/rich';
import css from './Forecast.module.css';

const P1 = (x: number) => Math.round(x * 100) + '%';
/** Сколько вечеров показывать до «Показать все». */
const EV_SHOW = 6;

/** Кто из сегодняшнего состава был в отобранных играх: по вечерам — кого не было; ниже — кого нет ни в одной. */
function Evenings({ D, ev, miss }: { D: RawData; ev: LineupEvening[]; miss: Lineup['miss'] }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const list = all ? ev : ev.slice(0, EV_SHOW);
  return (
    <div className={css.evs}>
      <h3>{t('Кто был в этих играх')}</h3>
      <ul>
        {list.map((e) => (
          <li key={e.date + '|' + e.out.join('|')}>
            <b>{fd(e.date)}</b> <span className="mut">· {t('{{count}} игр', { count: e.n })} ·</span>{' '}
            {e.out.length ? (
              <>
                {t('не было:')} <span data-notr>{e.out.map((k) => name(D, k)).join(', ')}</span>
              </>
            ) : (
              t('все в сборе')
            )}
          </li>
        ))}
      </ul>
      {ev.length > EV_SHOW && (
        <button type="button" className="btn sm ghost" onClick={() => setAll((x) => !x)}>
          {all ? t('Свернуть') : t('Показать все ({{n}})', { n: ev.length })}
        </button>
      )}
      {miss.length > 0 && (
        <p>
          {t('Нет ни в одной из этих игр:')} <b data-notr>{miss.map((k) => name(D, k)).join(', ')}</b>
        </p>
      )}
    </div>
  );
}

export function FcLineup({ D, lu }: { D: RawData; lu: Lineup }) {
  const { t } = useTranslation();
  const { ks, L, NL, lv, GG, red, cr, rows, ev, miss } = lu;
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
      <Evenings D={D} ev={ev} miss={miss} />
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
