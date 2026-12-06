// «Соперники»: мой % побед вместе с игроком и против него, доны; полная таблица (rivals() в site/index.html).
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipTable } from '../../components/Clip';
import { Panel } from '../../components/Panel';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useRoute } from '../../hooks/useRoute';
import { pct } from '../../lib/format';
import { isF, makeKey } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { myAvg, rivals, rivalsOrder, tone, type Rival } from '../../lib/stats/rivals';
import { setS, useS } from '../../stores/settings';
import { useData } from '../../stores/data';
import type { ViewProps } from '../registry';
import { useSnapCols } from './snap';
import css from './Rivals.module.css';

const RMIN = [1, 5, 10, 20, 50, 100, 200, 300];
const RSORT: [string, string][] = [
  ['n', 'Больше игр'],
  ['s', 'Лучше вместе'],
  ['o', 'Лучше против'],
];
const COLS: [string, string][] = [
  ['name', 'Игрок'],
  ['n', 'Игр вместе'],
  ['swp', 'В одной команде'],
  ['owp', 'Против него'],
  ['dn', 'Игр / моих побед'],
  ['dk', 'Он убил меня первым'],
  ['mn', 'Игр / моих побед'],
  ['mk', 'Я убил его первым'],
  ['sh', 'Игр / моих побед'],
  ['shk', 'Я убил его первым'],
];
const LIM = 20;

const Fiim = ({ k }: { k: Rival['k'] }) =>
  isF(k) ? (
    <>
      {' '}
      <span className="src">fiim</span>
    </>
  ) : null;

/** Игр / моих побед: «n / w» или «—». */
function GW({ n, w }: { n: number; w: number }) {
  if (!n) return <>—</>;
  return (
    <>
      {n} <span className="mut">/</span> <b style={{ color: 'var(--ok)' }}>{w}</b>
    </>
  );
}

/** Половинка полосы: мой % побед вместе (l) или против (r). */
function Half({ w, n, sd, AV }: { w: number; n: number; sd: 'l' | 'r'; AV: number }) {
  if (!n) {
    return (
      <span className={css.bh + ' ' + css[sd]}>
        <span className="mut">—</span>
      </span>
    );
  }
  const b = <b>{pct(w, n)}</b>;
  const i = <i style={{ width: Math.round((w / n) * 78) + '%', background: tone(w, n, AV) }}></i>;
  return (
    <span className={css.bh + ' ' + css[sd]}>
      {sd === 'l' ? (
        <>
          {b}
          {i}
        </>
      ) : (
        <>
          {i}
          {b}
        </>
      )}
    </span>
  );
}

function Dd({ a, b }: { a: string; b: ReactNode }) {
  const { t } = useTranslation();
  return (
    <>
      <span>{t(a)}</span>
      <b>{b}</b>
    </>
  );
}

function RivalRow({ o, lim, hidden, AV }: { o: Rival; lim: boolean; hidden: boolean; AV: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wins = (w: number, n: number) => (n ? `${w} ${t('побед из')} ${n}` : '—');
  return (
    <div
      className={css.bfr + (lim ? ' ' + css.lim : '') + (hidden ? ' ' + css.nohit : '')}
      data-nm={o.name.toLowerCase()}
      data-lim={lim ? '' : undefined}
      data-nohit={hidden ? '' : undefined}
    >
      <button type="button" className={css.bfb} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={css.bn}>
          {o.name}
          <Fiim k={o.k} />
          <small>{t('{{count}} игр', { count: o.n })}</small>
        </span>
        <Half w={o.sw} n={o.sn} sd="l" AV={AV} />
        <Half w={o.ow} n={o.on} sd="r" AV={AV} />
      </button>
      <div className={css.bfd} hidden={!open}>
        <div className={css.bfg}>
          <Dd a="В одной команде" b={wins(o.sw, o.sn)} />
          <Dd a="Против него" b={wins(o.ow, o.on)} />
          <Dd a="Он дон, я красный" b={<GW n={o.dn} w={o.dw} />} />
          <Dd a="Он убил меня первым" b={o.dn ? o.dk : '—'} />
          <Dd a="Я дон, он красный" b={<GW n={o.mn} w={o.mw} />} />
          <Dd a="Я убил его первым" b={o.mn ? o.mk : '—'} />
          <Dd a="Я дон, он шериф" b={<GW n={o.sh} w={o.shw} />} />
          <Dd a="Я убил его первым" b={o.sh ? o.shk : '—'} />
        </div>
        <p className="mut">{t('У донов: игр / моих побед.')}</p>
      </div>
    </div>
  );
}

/** «Вместе и против»: список-полосы с поиском, сортировкой и раскрытием строки. */
function Fly({ L, AV }: { L: Rival[]; AV: number }) {
  const { t } = useTranslation();
  const rsort = useS('rsort');
  const rmin = useS('rmin');
  const [q0, setQ] = useState('');
  const [all, setAll] = useState(false);
  const q = q0.trim().toLowerCase();
  const B = rivalsOrder(L, rsort);
  const hit = (o: Rival) => !q || o.name.toLowerCase().includes(q);
  const found = q ? B.filter(hit).length : 0;
  const showAll = () => {
    if (all) document.getElementById('bfl')?.closest('.pan')?.scrollIntoView({ block: 'start' });
    setAll(!all);
  };
  return (
    <Panel title="Вместе и против" className={'full ' + css.rv}>
      <p className={'mut ' + css['rv-i']}>
        {t('Слева — мой % побед, когда мы с ним в одной команде, справа — когда играем друг против друга. Нажми на строку — подробности.')}
      </p>
      <div className={css['rv-c']}>
        <input
          type="search"
          id="rq"
          placeholder={t('Поиск по нику')}
          aria-label={t('Поиск по нику')}
          autoComplete="off"
          value={q0}
          onChange={(e) => setQ(e.target.value)}
        />
        <label className={css['rv-min']}>
          <span className="mut">{t('Минимум игр вместе')}</span>
          <select id="rmin" value={rmin} onChange={(e) => setS({ rmin: +e.target.value })}>
            {RMIN.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className={'seg ' + css['rv-s']} id="rsort" role="group" aria-label={t('Сортировка')}>
          {RSORT.map(([k, l]) => (
            <button key={k} type="button" data-rs={k} className={rsort === k ? 'on' : ''} onClick={() => setS({ rsort: k })}>
              {t(l)}
            </button>
          ))}
        </div>
      </div>
      <div className={css['rv-lg']}>
        <span>
          <i style={{ background: 'var(--ok)' }}></i>
          {t('лучше моего среднего')}
        </span>
        <span>
          <i style={{ background: 'var(--red)' }}></i>
          {t('хуже моего среднего')}
        </span>
        <span>
          {t('мой средний:')} <b>{Math.round(AV * 100)}%</b>
        </span>
      </div>
      <div className={css.bfh}>
        <span>{t('Игрок')}</span>
        <span>{t('← вместе с ним')}</span>
        <span>{t('против него →')}</span>
      </div>
      <div className={css.bfl + (all || q ? ' ' + css.all : '')} id="bfl" data-all={all || q ? '' : undefined}>
        {B.length ? (
          B.map((o, i) => <RivalRow key={String(o.k)} o={o} lim={i >= LIM} hidden={!hit(o)} AV={AV} />)
        ) : (
          <p className="mut">{t('Нет игроков с таким числом игр вместе.')}</p>
        )}
      </div>
      {B.length > LIM && (
        <button type="button" className={'btn ghost sm ' + css['rv-all']} id="rvAll" data-n={B.length} hidden={!!q} onClick={showAll}>
          {all ? t('Свернуть') : `${t('Показать все')} (${B.length})`}
        </button>
      )}
      <p className={'mut ' + css['rv-n']} id="rvN" hidden={!q}>
        {q ? (found ? `${t('Найдено:')} ${found}` : t('Никого не нашлось')) : ''}
      </p>
    </Panel>
  );
}

export default function RivalsView(_: ViewProps) {
  const ctx = useData((s) => s.ctx);
  const { me } = useRoute();
  const src = useS('src');
  const per = useS('per');
  const rmin = useS('rmin');
  const sort = useS('sort');
  const dir = useS('dir');
  const mobile = useIsMobile();
  const [q0, setQ] = useState('');
  const ready = !!ctx && me != null;
  const sel = ready ? selectGames(ctx.D, makeKey(ctx), { src, per }, me) : null;
  const r = sel && me != null ? rivals(ctx!.D, sel.M, me, rmin, sort, dir) : null;
  useSnapCols('pt', mobile, [r?.L.length, sort, dir, q0]);
  if (!sel || !r) return null;
  const { L, P } = r;
  const AV = myAvg(sel.M);
  const q = q0.toLowerCase();
  const sortOn = (k: string) => (sort === k ? setS({ dir: -dir }) : setS({ sort: k, dir: k === 'name' ? 1 : -1 }));

  return (
    <div className="grid">
      <Fly L={L} AV={AV} />
      <RivalsTable L={L} P={P.size} q={q} q0={q0} setQ={setQ} sort={sort} dir={dir} sortOn={sortOn} />
    </div>
  );
}

interface TableProps {
  L: Rival[];
  P: number;
  q: string;
  q0: string;
  setQ: (s: string) => void;
  sort: string;
  dir: number;
  sortOn: (k: string) => void;
}

function RivalsTable({ L, P, q, q0, setQ, sort, dir, sortOn }: TableProps) {
  const { t } = useTranslation();
  const cell = (w: number, n: number) =>
    n ? (
      <>
        {pct(w, n)}{' '}
        <span className="mut">
          {w}/{n}
        </span>
      </>
    ) : (
      '—'
    );
  const shown = (o: Rival) => (o.name + (isF(o.k) ? ' fiim' : '')).toLowerCase().includes(q);
  return (
    <Panel title="Все цифры таблицей" className="full">
      <div className="row">
        <input type="search" id="q" placeholder={t('Поиск по нику')} aria-label={t('Поиск по нику')} value={q0} onChange={(e) => setQ(e.target.value)} />
        <span className="mut">
          {t('{{count}} игроков', { count: L.length })} {t('из')} {P}
        </span>
      </div>
      <ClipTable id="pt" rows={L.length} expand={!!q}>
        <thead>
          <tr className={css.grp} data-grp>
            <th></th>
            <th></th>
            <th colSpan={2}>{t('Мои победы')}</th>
            <th colSpan={2}>
              {t('Он дон, я красный')}
              <span className={css.hm}> {t('(мирный или шериф)')}</span>
            </th>
            <th colSpan={2}>{t('Я дон, он красный')}</th>
            <th colSpan={2}>{t('Я дон, он шериф')}</th>
          </tr>
          <tr>
            {COLS.map(([c, l]) => (
              <th key={c} data-c={c} onClick={() => sortOn(c)}>
                {t(l)}
                {sort === c ? (dir > 0 ? ' ↑' : ' ↓') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {L.map((o) => (
            <tr key={String(o.k)} style={shown(o) ? undefined : { display: 'none' }}>
              <td>
                {o.name}
                <Fiim k={o.k} />
              </td>
              <td>{o.n}</td>
              <td>{cell(o.sw, o.sn)}</td>
              <td>{cell(o.ow, o.on)}</td>
              <td>
                <GW n={o.dn} w={o.dw} />
              </td>
              <td>{o.dn ? o.dk : '—'}</td>
              <td>
                <GW n={o.mn} w={o.mw} />
              </td>
              <td>{o.mn ? o.mk : '—'}</td>
              <td>
                <GW n={o.sh} w={o.shw} />
              </td>
              <td>{o.sh ? o.shk : '—'}</td>
            </tr>
          ))}
        </tbody>
      </ClipTable>
      <p className="note">
        {t(
          'Заголовки сортируют. В колонках «Он дон / Я дон» — число игр / сколько из них я выиграл. Метка fiim — игрок не связан с аккаунтом imafia (связь можно задать во вкладке «Ники»).',
        )}
      </p>
    </Panel>
  );
}
