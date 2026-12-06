// «Визуализации»: Партнёры (карта / круг соседей + подробности пары + «Что это значит»), Игровой стол,
// Профиль ролей, Форма во времени, Календарь вечеров (старые viz()/vizDraw() и обработчики #vzSeg…#vnSeg).
import { useTranslation } from 'react-i18next';
import { Busy } from '../../components/Busy';
import { useCalc } from '../../lib/calc/useCalc';
import { name, roster } from '../../lib/players';
import { pk } from '../../lib/stats/viz';
import type { PlayerKey } from '../../lib/types';
import { setS, useS } from '../../stores/settings';
import type { ViewProps } from '../registry';
import { useSel } from '../overview/useSel';
import { Calendar } from './Calendar';
import { netCalc } from './net';
import type { NetQuery } from './netCompute';
import { FormChart } from './FormChart';
import { NetBubbles } from './NetBubbles';
import { NetScatter } from './NetScatter';
import { NetSummary } from './NetSummary';
import { PairDetail } from './PairDetail';
import { Radar } from './Radar';
import { Seg } from './Seg';
import { TableChart } from './TableChart';
import css from './Viz.module.css';

/** Вкладки: значение, полное название, короткое (на мобильном). */
const VZ: [string, string, string][] = [
  ['net', 'Партнёры', 'Партнёры'],
  ['table', 'Игровой стол', 'Стол'],
  ['radar', 'Профиль ролей', 'Роли'],
  ['form', 'Форма во времени', 'Форма'],
  ['cal', 'Календарь вечеров', 'Календарь'],
];
const ROLES: [number, string][] = [[0, 'Все роли'], [1, 'Мирный'], [2, 'Шериф'], [3, 'Мафия'], [4, 'Дон']];
const MODES: [string, string][] = [['win', 'Процент побед'], ['fk', 'Убит первым']];
const WINDOWS: [number, string][] = [[10, 'по 10 игр'], [20, 'по 20 игр'], [40, 'по 40 игр']];
const NETS: [string, string][] = [['scatter', 'Карта: с ним и против'], ['bub', 'Круг соседей']];
const MINS = [5, 10, 20, 40, 80];

/** Выбор точки на карте/круге: повторный клик снимает выбор; подробности пары — в поле зрения. */
function pickPair(k: string, cur: string | null) {
  setS({ vsel: cur === k ? null : k });
  setTimeout(() => document.getElementById('pdet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
}

export default function VizView(_: ViewProps) {
  const { t } = useTranslation();
  const sel = useSel();
  const vzRaw = useS('vz');
  const vr = +useS('vr');
  const vm = useS('vm');
  const vw = +useS('vw');
  const vnRaw = useS('vn');
  const vmin = +useS('vmin');
  const vsel = useS('vsel');
  const vcmpRaw = useS('vcmp');
  const src = useS('src');
  const per = useS('per');
  // «Партнёры» (partners + netSummary) — в Web Worker'е (net.ts), только когда открыта эта вкладка.
  const nq: NetQuery | null = sel && vzRaw === 'net' ? { src, per, me: sel.me } : null;
  const net = useCalc(netCalc, sel?.ctx ?? null, nq, nq ? `${nq.src}|${nq.per}|${typeof nq.me}:${nq.me}` : '');
  const L = net.r?.L ?? null;
  const N = net.r?.N ?? null;
  if (!sel) return null;
  const { ctx, A } = sel;
  const D = ctx.D;
  const meK = sel.me;
  const Mm = sel.M;
  const vz = VZ.some(([v]) => v === vzRaw) ? vzRaw : 'table';
  const vn = vnRaw === 'bub' ? 'bub' : 'scatter';
  const cmp: PlayerKey | null = vcmpRaw != null && vcmpRaw !== '' && String(pk(String(vcmpRaw))) !== String(meK) ? pk(String(vcmpRaw)) : null;
  const roleSeg = <Seg id="vrSeg" items={ROLES.map(([v, l]) => [v, t(l)])} value={vr} onPick={(v) => setS({ vr: v })} />;

  let body = null;
  if (vz === 'table') {
    body = (
      <div className="pan">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{vm === 'fk' ? t('Стол: как часто меня убивают первым') : t('Стол: мой процент побед по месту')}</h2>
          {roleSeg}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <Seg id="vmSeg" items={MODES.map(([v, l]) => [v, t(l)])} value={vm} onPick={(v) => setS({ vm: v })} />
        </div>
        <div className="fig" style={{ height: 'min(560px,78vw)' }}>
          <TableChart M={Mm} vr={vr} vm={vm} />
        </div>
        <p className="note">
          {t('Сектор — место за столом. Цвет: красный — чаще проигрываю, зелёный — чаще выигрываю (в режиме «Убит первым» — как часто убивают первым на этом месте: около 10% — серый, реже — зелёный, чаще — красный; для мафии и дона это самострелы — в клубе их всего 3 за все игры). Толщина сектора — сколько раз сидел. Места с менее чем 3 играми серые.')}
        </p>
      </div>
    );
  } else if (vz === 'form') {
    const G = vr == 0 ? Mm : Mm.filter((g) => g.role == vr);
    body = (
      <div className="pan">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>
            {`${t('Форма: процент побед за последние {{w}} игр в каждый момент', { w: vw })} · ${t('всего {{count}} игр', { count: G.length })}`}
          </h2>
          <div className="row" style={{ margin: 0 }}>
            {roleSeg}
            <Seg id="vwSeg" items={WINDOWS.map(([v, l]) => [v, t(l)])} value={vw} onPick={(v) => setS({ vw: v })} />
          </div>
        </div>
        <div className="fig" style={{ height: 380, marginTop: 12 }}>
          <FormChart M={Mm} G={G} w={vw} />
        </div>
        <p className="note">
          {t('Линия — процент побед за последние N игр (в выбранной роли — за последние N игр в этой роли). Зелёная заливка — выше 50%, красная — ниже. Наведи — увидишь дату и значение.')}
        </p>
      </div>
    );
  } else if (vz === 'cal') {
    body = (
      <div className="pan">
        <h2>{t('Календарь игровых вечеров')}</h2>
        <Calendar M={Mm} />
        <p className="note">{t('Клетка — день. Цвет — доля побед в этот вечер: красный — проиграл больше, зелёный — выиграл больше. Наведи — увидишь счёт.')}</p>
      </div>
    );
  } else if (vz === 'radar') {
    const R = roster(ctx).list.slice(0, 60).filter(([k]) => k !== meK);
    body = (
      <div className="pan">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{t('Профиль: {{name}} против клуба', { name: name(D, meK) })}</h2>
          <select id="vcmp" aria-label={t('Сравнить с игроком')} value={cmp != null ? String(cmp) : ''} onChange={(e) => setS({ vcmp: e.target.value })}>
            <option value="">{t('Сравнить с игроком…')}</option>
            {R.map(([k]) => (
              <option key={String(k)} value={String(k)}>
                {name(D, k)}
              </option>
            ))}
          </select>
        </div>
        <div className="fig" style={{ height: 'min(520px,80vw)', marginTop: 8 }}>
          <Radar D={D} A={A} me={meK} cmp={cmp} />
        </div>
        <p className="note">
          {t('Оси: процент побед в каждой роли, «Выживает 1-ю ночь» — доля игр за город, где не убит первым, «Доп. баллы» — средний доп. балл (0,5 = край). Серая область — средний игрок клуба в этом фильтре.')}
        </p>
      </div>
    );
  } else {
    const pick = (k: string) => pickPair(k, vsel);
    body = (
      <div className="pan">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{t('Партнёры и соперники: {{name}}', { name: name(D, meK) })}</h2>
          <Seg id="vnSeg" items={NETS.map(([v, l]) => [v, t(l)])} value={vn} onPick={(v) => setS({ vn: v })} />
        </div>
        {vn === 'scatter' && (
          <div className="row" style={{ marginTop: 12 }}>
            <label className="mut" htmlFor="vmin">
              {t('Минимум игр вместе за столом')}
            </label>
            <select id="vmin" value={vmin} onChange={(e) => setS({ vmin: +e.target.value })}>
              {MINS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={'fig ' + css.sc} id="vzbox" style={{ height: vn === 'scatter' ? 'min(760px,95vw)' : 'min(640px,90vw)', marginTop: 12 }}>
          {!L ? null : vn === 'scatter' ? (
            <NetScatter D={D} L={L} AV={Mm.length ? Mm.filter((g) => g.won).length / Mm.length : 0.5} vmin={vmin} vsel={vsel} onPick={pick} />
          ) : (
            <NetBubbles D={D} L={L} vsel={vsel} onPick={pick} />
          )}
        </div>
        {vsel != null && <PairDetail D={D} M={Mm} me={meK} k={pk(vsel)} onClose={() => setS({ vsel: null })} />}
        {N && <NetSummary D={D} N={N} mode={vn} />}
        <p className="note">
          {vn === 'scatter'
            ? t('По горизонтали — мой процент побед, когда мы в одной команде, по вертикали — когда играем друг против друга. Красные линии — мой средний процент побед: квадранты считаются от него (выше или ниже моего обычного уровня). Серый пунктир — 50%. Шкалы приближены к данным. Цвет — квадрант, размер — сколько игр вместе. Подписаны те, для кого хватает места; остальных видно при наведении. Нажми на точку — под графиком откроется подробная статистика пары.')
            : t('Каждый кружок — игрок из 40 самых частых соседей по столу. Размер — сколько игр вместе, цвет — мой процент побед в одной команде с ним (зелёный — хорошо, красный — плохо). В маленьких кружках — начало ника. Нажми на кружок — под графиком откроется подробная статистика пары.')}
        </p>
      </div>
    );
  }

  return (
    <>
      <Busy on={net.busy} />
      <p className={'mut ' + css.vzint} style={{ marginTop: 0 }}>
        {t('Все графики считаются для выбранного игрока и фильтров. Наведи на элемент — увидишь цифры.')}
      </p>
      <div className="row">
        <Seg
          id="vzSeg"
          items={VZ.map(([v, full, short]) => [
            v,
            <>
              <span className={css.lf}>{t(full)}</span>
              <span className={css.ls}>{t(short)}</span>
            </>,
          ])}
          value={vz}
          onPick={(v) => setS({ vz: v })}
        />
      </div>
      {body}
    </>
  );
}
