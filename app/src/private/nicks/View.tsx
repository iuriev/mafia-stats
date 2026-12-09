// «Ники» (только владельцу): основа — игрок imafia, к нему привязываются ник fiim и игрок emotion.
// Для каждого сайта — связанный ник или предложение похожего (подтвердить), выбор из списка, сброс правки.
// Поиск — с задержкой 250 мс (#nq), фильтр — #nfSeg; открытый выбор — S.ne = '<сайт>:<uid>'.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipTable } from '../../components/Clip';
import { Panel } from '../../components/Panel';
import { fd } from '../../lib/format';
import type { NickCtx, NickOverrides } from '../../lib/types';
import { useData } from '../../stores/data';
import { setS, useS } from '../../stores/settings';
import type { ViewProps } from '../../views/registry';
import { K } from '../lib/k';
import { type LinkRow, type LinkSrc, LINK_SRCS, linkChoose, linkFilter, linkKpis, linkRows, ownKeys, srcApis } from '../lib/linkTable';
import { applyOV, useNickSave } from './save';
import css from './Nicks.module.css';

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
const SITE: Record<LinkSrc, string> = { f: 'fiim', e: 'emotion' };
const COL: Record<LinkSrc, string> = { f: K('Ник в fiim'), e: K('Ник в emotion') };

/** Ячейка одного сайта: связь или предложение, кнопки; в режиме правки — выбор из списка. */
function SideCell({ ctx, r, s, OV, edit }: { ctx: NickCtx; r: LinkRow; s: LinkSrc; OV: NickOverrides; edit: boolean }) {
  const { t } = useTranslation();
  const side = r[s];
  const set = (next: NickOverrides) => void applyOV(next);
  const tg = TG[side.m] ?? TG.none!;
  const own = ownKeys(ctx, OV, r, s);
  const lab = `${t(COL[s])}: ${r.n}`;
  if (edit) {
    const near = new Set(side.cands.map((c) => c.key));
    return (
      <div className={css.cell}>
        <select
          data-ns={s + ':' + r.u}
          aria-label={lab}
          value={side.linked[0]?.key ?? ''}
          onChange={(e) => {
            setS({ ne: null });
            set(linkChoose(ctx, OV, r, s, e.target.value));
          }}
        >
          <option value="">{t('— не связан —')}</option>
          {side.cands.length > 0 && (
            <optgroup label={t('Похожие')}>
              {side.cands.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.n} ({c.g})
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={t('Все')}>
            {srcApis(ctx)
              [s].alts.filter((a) => !near.has(a.key))
              .map((a) => (
                <option key={a.key} value={a.key}>
                  {a.n} ({a.g})
                </option>
              ))}
          </optgroup>
        </select>
        <button type="button" className={css.lnk} data-nd="1" onClick={() => setS({ ne: null })}>
          {t('Готово')}
        </button>
      </div>
    );
  }
  return (
    <div className={css.cell}>
      <div className={css.nick}>
        {side.linked.length ? (
          <span data-notr>
            {side.linked.map((l, i) => (
              <span key={l.key}>
                {i > 0 && ', '}
                {l.n} <span className="mut">({l.g})</span>
              </span>
            ))}
          </span>
        ) : side.sug ? (
          <span data-notr className={css.sug}>
            {side.sug.n} <span className="mut">({side.sug.g})</span>
          </span>
        ) : (
          <span className="mut">—</span>
        )}
      </div>
      <div className={css.meta}>
        <span className={'tag ' + tg[0]}>{t(tg[1])}</span>
        {side.sug && (
          <button
            type="button"
            className={css.ok}
            data-nok={side.sug.key}
            aria-label={`${t('Подтвердить')}: ${side.sug.n} → ${r.n}`}
            onClick={() => set(linkChoose(ctx, OV, r, s, side.sug!.key))}
          >
            ✓ {t('Подтвердить')}
          </button>
        )}
        <button type="button" className={css.lnk} data-ne={s + ':' + r.u} aria-label={`${t('Изменить')} — ${lab}`} onClick={() => setS({ ne: s + ':' + r.u })}>
          {t('Изменить')}
        </button>
        {own.length > 0 && (
          <button
            type="button"
            className={css.lnk}
            data-nr={s + ':' + r.u}
            aria-label={`${t('Сбросить')} — ${lab}`}
            onClick={() => {
              const next = { ...OV };
              for (const k of own) delete next[k];
              set(next);
            }}
          >
            {t('Сбросить')}
          </button>
        )}
      </div>
    </div>
  );
}

export default function NicksView(_: ViewProps) {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const OV = useData((s) => s.OV);
  const nf = useS('nf');
  const nq = useS('nq');
  const ne = useS('ne');
  const msg = useNickSave((s) => s.msg);
  const [q, setQ] = useState(nq);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!ctx) return null;

  const rows = linkRows(ctx);
  const L = linkFilter(rows, nf, nq);
  const kp = linkKpis(rows);
  const onQ = (v: string) => {
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setS({ nq: v }), 250);
  };
  const kpis: [string, string][] = [
    [String(kp.all), t('игроков imafia')],
    [String(kp.f), t('связано с fiim')],
    [String(kp.e), t('связано с emotion')],
    [String(kp.check), t('проверить')],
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
            'Основа — игрок imafia. К нему привязываются ник на fiim и игрок на emotion.games: связь говорит, что это один человек, и от неё зависит вся общая статистика. Если связи нет, сайт предлагает самый похожий ник — он не учитывается, пока ты его не подтвердишь. «Изменить» — выбрать вручную: сверху похожие ники, ниже все. Игрок emotion без связи — гость: в списки игроков он не попадает. Правки сохраняются сразу и применяются ко всем вкладкам.',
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
        <ClipTable rows={L.length} expand={!!nq} className={css.tbl}>
          <colgroup>
            <col className={css.cPl} />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>{t('Игрок imafia')}</th>
              {LINK_SRCS.map((s) => (
                <th key={s}>{t(COL[s])}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {L.length ? (
              L.map((r) => (
                <tr key={r.u} data-u={r.u}>
                  <td>
                    <b data-notr>{r.n}</b>
                    <div className="mut">
                      {t('{{count}} игр', { count: r.g })}
                      {r.lg ? ` · ${fd(r.lg)}` : ''}
                    </div>
                  </td>
                  {LINK_SRCS.map((s) => (
                    <td key={s} data-site={SITE[s]}>
                      <SideCell ctx={ctx} r={r} s={s} OV={OV} edit={ne === s + ':' + r.u} />
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="empty">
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
