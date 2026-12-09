// «Обзор»: KPI, роли, процент побед по ходу игр, по годам, вечер за вечером (старый overview()).
import { useTranslation } from 'react-i18next';
import { ClipTable } from '../../components/Clip';
import { gameTitle } from '../../components/bits';
import { Panel } from '../../components/Panel';
import { navigate } from '../../hooks/useRoute';
import { fd, pct, RL, RN, SRC_NAME } from '../../lib/format';
import type { Src } from '../../lib/types';
import { glimFor } from '../../lib/stats/games';
import { overviewStats } from '../../lib/stats/overview';
import { setS, useS } from '../../stores/settings';
import { focusGameLater } from '../games/focus';
import { CumChart } from './CumChart';
import { EveningOrder } from './EveningOrder';
import { MyRecords } from './Records';
import css from './Overview.module.css';
import { useSel } from './useSel';

const KPI = ['игр', 'побед', 'побед за город', 'побед за мафию', 'доп. балл за игру', 'раз убит первым'];

export default function Overview() {
  const { t } = useTranslation();
  const sel = useSel();
  const evAll = useS('evAll');
  const src = useS('src');
  const per = useS('per');
  if (!sel) return null;
  const { M, meCode } = sel;
  const o = overviewStats(M);
  if (!o) return <div className="empty">{t('Нет игр в выбранном периоде и источнике.')}</div>;
  const days = o.evenings;
  const shown = evAll ? days : days.slice(0, 12);
  const open = (id: string) => {
    setS({ gall: false, gr: '0', gres: '', gpl: '', glim: glimFor(M, id) });
    focusGameLater(id);
    navigate('games-' + meCode);
  };
  return (
    <div className="grid">
      <div className="kpis full">
        {o.text.map((v, i) => (
          <div className="kpi" key={i}>
            <div className="v">{v}</div>
            <div className="l">{t(KPI[i]!)}</div>
          </div>
        ))}
      </div>
      <div className={css.roles + ' full'}>
        {o.roles.map((x) => (
          <div className={css.rc + ' ' + css['r' + x.r]} key={x.r} data-rc={x.r}>
            <div className={css.n}>{t(RN[x.r])}</div>
            <div className={css.v}>{x.pct}</div>
            <div className={css.s}>
              {t('{{count}} побед из {{total}}', { count: x.w, total: x.n })} {t('· допы')} {x.exS}
            </div>
          </div>
        ))}
      </div>
      <Panel title="Процент побед по ходу игр">
        <div className="fig">
          <CumChart M={M} />
        </div>
        <p className="note">{t('Накопительный процент побед после каждой игры, пунктир — 50%.')}</p>
      </Panel>
      <EveningOrder M={M} />
      <MyRecords ctx={sel.ctx} A={sel.A} f={{ src, per }} me={sel.me} />
      <Panel title="По годам и источникам">
        <ClipTable rows={o.years.length}>
          <thead>
            <tr>
              <th>{t('Год')}</th>
              <th>{t('Источник')}</th>
              <th>{t('Игр')}</th>
              <th>{t('Побед')}</th>
            </tr>
          </thead>
          <tbody>
            {o.years.map(([k, [n, w]]) => {
              const [y, s] = k.split('|');
              return (
                <tr key={k}>
                  <td>{y}</td>
                  <td>
                    <span className="src">{SRC_NAME[s as Src]}</span>
                  </td>
                  <td>{n}</td>
                  <td>{pct(w, n)}</td>
                </tr>
              );
            })}
          </tbody>
        </ClipTable>
      </Panel>
      <Panel title="Вечер за вечером" className="full">
        <div className={css.eve}>
          {shown.map(([d, gs]) => (
            <div className={css.ev} key={d} data-day={d}>
              <span className="mut">{fd(d)}</span>
              <span className={css.chips}>
                {gs.map((g) => {
                  const c = g.role >= 3 ? 'var(--blk)' : g.role === 2 ? 'var(--gold)' : 'var(--red)';
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className={css.chip + (g.won ? ' ' + css.w : '')}
                      data-g={g.id}
                      title={`${gameTitle(t, g)} · ${t(RN[g.role])} · ${t(g.won ? 'победа' : 'поражение')}`}
                      style={{ borderColor: c, background: g.won ? c : undefined }}
                      onClick={() => open(g.id)}
                    >
                      {RL[g.role]}
                    </button>
                  );
                })}
              </span>
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <span className="mut">{t('Буква — моя роль, заливка — победа. Нажми, чтобы открыть игру.')}</span>
          {days.length > 12 && (
            <button type="button" className="btn ghost sm" id="evAll" onClick={() => setS({ evAll: !evAll })}>
              {evAll ? t('Свернуть') : t('Показать все {{count}} вечеров', { count: days.length })}
            </button>
          )}
        </div>
      </Panel>
    </div>
  );
}
