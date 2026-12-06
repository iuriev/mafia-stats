// «Ники imafia ↔ fiim» (только владельцу): связь ников fiim с аккаунтами imafia, ручные правки.
// Перенос nicks() из site/private.js и обработчиков data-ns/ne/nd/nsk/nok/nr, #nfSeg, #nq (с задержкой 250 мс).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipTable } from '../../components/Clip';
import { Panel } from '../../components/Panel';
import { fd } from '../../lib/format';
import { mapNick, name } from '../../lib/players';
import type { NickOverrides } from '../../lib/types';
import { useData } from '../../stores/data';
import { setS, useS } from '../../stores/settings';
import type { ViewProps } from '../../views/registry';
import { K } from '../lib/k';
import { nextSort, nickFilter, nickKpis, nickRows, nickSort } from '../lib/nickTable';
import { applyOV, useNickSave } from './save';

/** Ярлыки способа связи: класс и подпись. */
const TG: Record<string, [string, string]> = {
  exact: ['t-exact', K('точно: та же игра')],
  nick: ['t-nick', K('ник совпадает')],
  likely: ['t-likely', K('вероятно, проверь')],
  manual: ['t-manual', K('задано вручную')],
  none: ['t-none', K('не связан')],
};
const FILTERS: [string, string][] = [
  ['check', 'Проверить'],
  ['all', 'Все'],
  ['linked', 'Связанные'],
  ['none', 'Не связанные'],
];
const COLS: [string, string][] = [
  ['n', 'Ник на fiim'],
  ['g', 'Игр'],
  ['p', 'Период'],
  ['lg', 'Последняя игра'],
  ['u', 'Аккаунт imafia'],
  ['m', 'Как связан'],
];
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export default function NicksView(_: ViewProps) {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const OV = useData((s) => s.OV);
  const nf = useS('nf');
  const nq = useS('nq');
  const ne = useS('ne');
  const nsk = useS('nsk');
  const nsd = useS('nsd');
  const msg = useNickSave((s) => s.msg);
  const [q, setQ] = useState(nq);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const D = ctx?.D;
  const opts = useMemo(() => (D ? Object.entries(D.PL).sort((a, b) => a[1].localeCompare(b[1])) : []), [D]);
  if (!ctx || !D) return null;
  const rows = nickRows(ctx);
  const L = nickFilter(ctx, rows, nf, nq, nsk, nsd);
  const kp = nickKpis(rows);
  const srt = nickSort(nsk, nsd);

  const setOv = (next: NickOverrides) => void applyOV(next);
  const without = (n: string) => {
    const o = { ...OV };
    delete o[n];
    return o;
  };
  const choose = (n: string, val: string) => {
    const v = val === '' ? null : +val;
    const def = D.FM[n] ? D.FM[n][0] : null;
    setS({ ne: null });
    setOv(v === def ? without(n) : { ...OV, [n]: v });
  };
  const onQ = (v: string) => {
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setS({ nq: v }), 250);
  };

  const kpis: [string, string][] = [
    [String(kp.linked), t('ников fiim связано')],
    [String(kp.linkedU), t('игроков imafia найдено')],
    [String(kp.unl), t('ников только на fiim')],
    [kp.seats + '/' + kp.seatsAll, t('мест в играх fiim связано')],
  ];

  return (
    <div className="grid">
      <div className="kpis full">
        {kpis.map(([v, l]) => (
          <div className="kpi" key={l}>
            <div className="v">{v}</div>
            <div className="l">{l}</div>
          </div>
        ))}
      </div>
      <Panel title={t('Сопоставление ников')} className="full">
        <p className="mut" style={{ marginTop: 0 }}>
          {t(
            'Связь говорит, что ник на fiim и аккаунт на imafia — один человек. От неё зависит вся общая статистика. «Точно» — та же игра записана на обоих сайтах с одинаковой рассадкой и ролями. Правки сохраняются сразу и применяются ко всем вкладкам. Эту вкладку видишь и меняешь только ты как владелец страницы.',
          )}
        </p>
        <div className="row">
          <div className="seg" id="nfSeg">
            {FILTERS.map(([v, l]) => (
              <button key={v} type="button" data-v={v} className={nf === v ? 'on' : ''} onClick={() => setS({ nf: v })}>
                {t(l)}
              </button>
            ))}
          </div>
          <input type="search" id="nq" value={q} placeholder={t('Поиск ника')} aria-label={t('Поиск ника')} onChange={(e) => onQ(e.target.value)} />
          <span className="mut" id="nsave">
            {t(msg)}
          </span>
        </div>
        <ClipTable rows={L.length} expand={!!nq}>
          <thead>
            <tr>
              {COLS.map(([k, l]) => {
                const on = srt.k === k;
                return (
                  <th
                    key={k}
                    data-nsk={k}
                    style={{ cursor: 'pointer', userSelect: 'none' }}
                    aria-sort={on ? (srt.d > 0 ? 'ascending' : 'descending') : 'none'}
                    onClick={() => setS(nextSort(nsk, nsd, k))}
                  >
                    {t(l)}
                    <span aria-hidden="true">{on ? (srt.d > 0 ? ' ↑' : ' ↓') : ''}</span>
                  </th>
                );
              })}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {L.length ? (
              L.map((r) => {
                const tg = TG[r.m] ?? TG.none!;
                const edit = ne === r.n;
                return (
                  <tr key={r.n}>
                    <td>{r.n}</td>
                    <td>{r.g}</td>
                    <td>
                      {r.first.slice(0, 7)} – {r.last.slice(0, 7)}
                    </td>
                    <td>{r.lg ? fd(r.lg) : '—'}</td>
                    <td>
                      {edit ? (
                        <select
                          data-ns={r.n}
                          aria-label={`${t('Аккаунт imafia для')} ${r.n}`}
                          value={r.u == null ? '' : String(r.u)}
                          onChange={(e) => choose(r.n, e.target.value)}
                        >
                          <option value="">{t('— не связан —')}</option>
                          {opts.map(([id, n]) => (
                            <option key={id} value={id}>
                              {n}
                            </option>
                          ))}
                        </select>
                      ) : r.u != null ? (
                        name(D, r.u)
                      ) : (
                        <span className="mut">—</span>
                      )}
                    </td>
                    <td>
                      <span className={'tag ' + tg[0]}>{t(tg[1])}</span>
                    </td>
                    <td>
                      {edit ? (
                        <button type="button" className="btn ghost sm" data-nd="1" onClick={() => setS({ ne: null })}>
                          {t('Готово')}
                        </button>
                      ) : (
                        <>
                          {r.m === 'likely' && r.u != null && (
                            <>
                              <button type="button" className="btn sm" data-nok={r.n} onClick={() => setOv({ ...OV, [r.n]: mapNick(ctx, r.n) })}>
                                {t('Подтвердить')}
                              </button>{' '}
                            </>
                          )}
                          <button type="button" className="btn ghost sm" data-ne={r.n} onClick={() => setS({ ne: r.n })}>
                            {t('Изменить')}
                          </button>
                          {own(OV, r.n) && (
                            <>
                              {' '}
                              <button type="button" className="btn ghost sm" data-nr={r.n} onClick={() => setOv(without(r.n))}>
                                {t('Сбросить')}
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="empty">
                  {t('Ничего не найдено')}
                </td>
              </tr>
            )}
          </tbody>
        </ClipTable>
      </Panel>
    </div>
  );
}
