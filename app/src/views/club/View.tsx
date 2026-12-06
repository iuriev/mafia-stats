// «Игроки и рейтинг клуба»: итоги клуба, игроки по ролям с профилем, место первой жертвы (club() в site/index.html).
import { useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar } from '../../components/bits';
import { ClipBars, ClipTable } from '../../components/Clip';
import { Panel } from '../../components/Panel';
import { useIsMobile } from '../../hooks/useIsMobile';
import { pct } from '../../lib/format';
import { isF, makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { club, clubDetail, type ClubAcc, type ClubRow } from '../../lib/stats/club';
import type { PlayerKey, RawData, Role } from '../../lib/types';
import { useData } from '../../stores/data';
import { setS, useS } from '../../stores/settings';
import type { ViewProps } from '../registry';
import { useSnapCols } from '../rivals/snap';
import css from './Club.module.css';
import { ClubRecords } from './Records';

const CMIN = [1, 5, 10, 20, 50, 100, 200, 300, 400, 500];
const COLS: [string, string][] = [
  ['name', 'Игрок'],
  ['n', 'Игр'],
  ['wp', 'Побед'],
  ['r1', 'Мирный'],
  ['r2', 'Шериф'],
  ['r3', 'Мафия'],
  ['r4', 'Дон'],
  ['ea', 'Доп/игра'],
  ['fk', 'Убит первым'],
];

/** Профиль игрока: доном кого убивает, кто убивает его, лучшие партнёры. */
function Detail({ D, o }: { D: RawData; o: ClubAcc }) {
  const { t } = useTranslation();
  const d = clubDetail(o);
  const nm = (k: PlayerKey) => name(D, k);
  return (
    <div className="pan full">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>
          {nm(o.k)} {isF(o.k) && <span className="src">{t('только fiim')}</span>}
        </h2>
        <button type="button" className="btn ghost sm" id="cpClose" onClick={() => setS({ cp: null })}>
          {t('Закрыть')}
        </button>
      </div>
      <p className="mut">
        {t('{{count}} игр', { count: o.n })} · {t('побед')} {pct(o.w, o.n)} · {t('доп. баллов в среднем')} {(o.ex / o.n).toFixed(2)} · {t('убит первым')}{' '}
        {t('{{count}} раз', { count: o.fk })} ({pct(o.fk, o.n)})
      </p>
      <div className="grid">
        <div>
          <h2>{t('Доном: кого убивает первым')}</h2>
          <p className="mut">
            {t('{{count}} игр', { count: o.dn })} {t('доном')} · {t('шериф первой ночью')} {t('{{count}} раз', { count: o.dsh })} ({pct(o.dsh, o.dn - o.dnone)})
          </p>
          <ClipBars>
            {d.dv.length ? (
              d.dv.slice(0, 10).map(([k, n]) => <Bar key={String(k)} name={nm(k)} v={n} max={d.dv[0]![1]} txt={n} cls="k" />)
            ) : (
              <div className="empty">{t('Не был доном')}</div>
            )}
          </ClipBars>
        </div>
        <div>
          <h2>{t('Кто его убивает первым (дон)')}</h2>
          <ClipBars>
            {d.kb.length ? (
              d.kb.slice(0, 8).map(([k, n]) => <Bar key={String(k)} name={nm(k)} v={n} max={d.kb[0]![1]} txt={n} />)
            ) : (
              <div className="empty">{t('Ни разу')}</div>
            )}
          </ClipBars>
          <h2 style={{ marginTop: 20 }}>{t('Лучшие партнёры (от 5 игр в одной команде)')}</h2>
          <ClipBars>
            {d.mates.length ? (
              d.mates
                .slice(0, 6)
                .map(([k, x]) => <Bar key={String(k)} name={nm(k)} v={x[1] / x[0]} max={1} txt={`${pct(x[1], x[0])} · ${x[1]}/${x[0]}`} cls="g" />)
            ) : (
              <div className="empty">{t('Мало данных')}</div>
            )}
          </ClipBars>
        </div>
      </div>
    </div>
  );
}

function RoleCell({ o, r }: { o: ClubRow; r: Role }) {
  const [n, w] = o.r[r];
  if (!n) return <td>—</td>;
  return (
    <td>
      {pct(w, n)}{' '}
      <span className="mut">
        {w}/{n}
      </span>
    </td>
  );
}

export default function ClubView(_: ViewProps) {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const src = useS('src');
  const per = useS('per');
  const cmin = useS('cmin');
  const cs = useS('cs');
  const cd = useS('cd');
  const cp = useS('cp');
  const mobile = useIsMobile();
  const [q0, setQ] = useState('');
  // Выборка клуба не зависит от игрока; ME берётся только чтобы попасть в общий кэш selectGames.
  const sel = ctx ? selectGames(ctx.D, makeKey(ctx), { src, per }, ctx.D.ME) : null;
  const c = sel ? club(ctx!.D, sel.A, cmin, cs, cd) : null;
  useSnapCols('ct', mobile, [c?.L.length, cs, cd, q0, cp]);
  if (!ctx || !sel || !c) return null;
  const D = ctx.D;
  const { A } = sel;
  const { P, L, redW, shFK, kills, seatFK } = c;
  const o = cp != null ? P.get(cp) : undefined;
  const mk = Math.max(1, ...seatFK);
  const q = q0.toLowerCase();
  const shown = (x: ClubRow) => (x.name + (isF(x.k) ? ' fiim' : '')).toLowerCase().includes(q);
  const sortOn = (k: string) => (cs === k ? setS({ cd: -cd }) : setS({ cs: k, cd: k === 'name' ? 1 : -1 }));
  const pick = (k: PlayerKey) => {
    setS({ cp: cp === k ? null : k });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const jump = (e: MouseEvent, id: string) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const kpis: [string | number, string][] = [
    [A.length, 'игр в выборке'],
    [pct(redW, A.length), 'побед города'],
    [pct(A.filter((g) => g.win === 2).length, A.length), 'побед мафии'],
    [pct(shFK, kills), 'шериф убит первым'],
    [P.size, 'игроков'],
  ];

  return (
    <div className="grid">
      <div className="kpis full">
        {kpis.map(([v, l]) => (
          <div className="kpi" key={l}>
            <div className="v">{v}</div>
            <div className="l">{t(l)}</div>
          </div>
        ))}
      </div>
      {o && <Detail D={D} o={o} />}
      {!mobile && (
        <nav className={css.jump + ' full'} aria-label={t('Разделы страницы')}>
          <a href="#" data-jump="sec-rec" onClick={(e) => jump(e, 'sec-rec')}>
            {t('Рекорды клуба')}
          </a>
          <a href="#" data-jump="sec-roles" onClick={(e) => jump(e, 'sec-roles')}>
            {t('Игроки по ролям')}
          </a>
          <a href="#" data-jump="sec-seat" onClick={(e) => jump(e, 'sec-seat')}>
            {t('Какое место убивают первым')}
          </a>
        </nav>
      )}
      <ClubRecords ctx={ctx} A={A} f={{ src, per }} onPlayer={pick} />
      <Panel title="Игроки клуба по ролям" className="full" id="sec-roles">
        <div className="row">
          <label htmlFor="cmin" className="mut">
            {t('Минимум игр')}
          </label>
          <select id="cmin" value={cmin} onChange={(e) => setS({ cmin: +e.target.value })}>
            {CMIN.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <input type="search" id="cq" placeholder={t('Поиск по нику')} aria-label={t('Поиск по нику')} value={q0} onChange={(e) => setQ(e.target.value)} />
          <span className="mut">{t('{{count}} игроков', { count: L.length })}</span>
        </div>
        <ClipTable id="ct" rows={L.length} wrap="scroll tbox" expand={!!q}>
          <thead>
            <tr>
              {COLS.map(([k, l]) => (
                <th key={k} data-cc={k} onClick={() => sortOn(k)}>
                  {t(l)}
                  {cs === k ? (cd > 0 ? ' ↑' : ' ↓') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {L.map((x) => (
              <tr
                key={String(x.k)}
                className={'click' + (cp === x.k ? ' sel' : '')}
                data-cp={String(x.k)}
                style={shown(x) ? undefined : { display: 'none' }}
                onClick={() => pick(x.k)}
              >
                <td>
                  {x.name}
                  {isF(x.k) && (
                    <>
                      {' '}
                      <span className="src">fiim</span>
                    </>
                  )}
                </td>
                <td>{x.n}</td>
                <td>{pct(x.w, x.n)}</td>
                <RoleCell o={x} r={1} />
                <RoleCell o={x} r={2} />
                <RoleCell o={x} r={3} />
                <RoleCell o={x} r={4} />
                <td>{x.ea.toFixed(2)}</td>
                <td>{x.fk}</td>
              </tr>
            ))}
          </tbody>
        </ClipTable>
        <p className="note">
          {t('Все игры клуба за выбранный период и источник. Таблица прокручивается внутри, шапка остаётся на месте. Нажми на игрока — откроется профиль.')}
        </p>
      </Panel>
      <Panel title="Какое место убивают первым" className="full" id="sec-seat">
        <ClipBars>
          {seatFK.map((n, i) => (
            <Bar key={i} name={`${t('Место')} ${i + 1}`} v={n} max={mk} txt={`${n} · ${pct(n, A.length)}`} cls="k" />
          ))}
        </ClipBars>
      </Panel>
    </div>
  );
}
