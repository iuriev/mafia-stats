// «Как прошёл год» (только владельцу): лента игр по месяцам, пики, роли год к году, люди, видео.
// Фильтр «Источник» действует, «Период» — нет: год выбирается на странице и хранится в адресе (#year.2026-p5686).
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RoleBadge } from '../../components/bits';
import { Panel } from '../../components/Panel';
import { navigate, useRoute } from '../../hooks/useRoute';
import { fd, pct, RN } from '../../lib/format';
import { code, name } from '../../lib/players';
import { buildHash } from '../../lib/route';
import { PERFECT_MIN, type RecVal } from '../../lib/stats/records';
import type { NickCtx, PlayerKey } from '../../lib/types';
import { useData } from '../../stores/data';
import { setS, useS } from '../../stores/settings';
import { loadAllVideos, useVideos } from '../../stores/videos';
import { openGameOf } from '../../views/games/focus';
import type { ViewProps } from '../../views/registry';
import { localToday } from '../lib/forecast';
import { rich } from '../lib/rich';
import { defaultYear, yearAir, yearsOf, yearStats, type YearCell, type YearMonth, type YearRole, type YearStats } from '../lib/year';
import s from './Year.module.css';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const DAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
const RES = { 1: 'победа', 0: 'ничья', '-1': 'поражение' } as const;
const CELL = { 1: 'win', 0: 'draw', '-1': 'loss' } as const;
/** Сколько новых лиц показать поимённо. */
const FRESH = 5;

type Open = (id: string) => void;

function Cell({ c, open }: { c: YearCell; open: Open }) {
  const { t } = useTranslation();
  const label = [fd(c.date), t(RN[c.role]), t(RES[c.res]), ...(c.nth ? [t('{{n}}-я игра', { n: c.nth })] : [])].join(' · ');
  return (
    <button
      type="button"
      className={[s.cell, s[CELL[c.res]], c.nth ? s.nth : ''].filter(Boolean).join(' ')}
      data-res={c.res}
      data-nth={c.nth ?? undefined}
      aria-label={label}
      title={label}
      onClick={() => open(c.id)}
    />
  );
}

function Month({ m, open }: { m: YearMonth; open: Open }) {
  const { t } = useTranslation();
  return (
    <div className={s.month} data-month={m.m + 1}>
      <b>{t(MONTHS[m.m]!)}</b>
      <div className={s.evs}>
        {m.evenings.map((e) => (
          <span className={s.ev} key={e[0]!.id}>
            {e.map((c) => (
              <Cell key={c.id} c={c} open={open} />
            ))}
          </span>
        ))}
      </div>
      <span className={s.score}>
        {t('{{w}} из {{n}}', { w: m.w, n: m.n })}
        {m.mark && <em className={m.mark === 'best' ? s.good : undefined}>{t(m.mark === 'best' ? 'лучший' : 'трудный')}</em>}
      </span>
    </div>
  );
}

function Tape({ Y, open }: { Y: YearStats; open: Open }) {
  const { t } = useTranslation();
  const marks = Y.months.flatMap((m) => m.evenings.flat()).filter((c) => c.nth);
  const draws = Y.months.some((m) => m.evenings.some((e) => e.some((c) => c.res === 0)));
  return (
    <Panel title="Весь год по играм" className="full">
      <div className={s.legend}>
        <span>
          <i className={`${s.cell} ${s.win}`} /> {t('победа')}
        </span>
        <span>
          <i className={`${s.cell} ${s.loss}`} /> {t('поражение')}
        </span>
        {draws && (
          <span>
            <i className={`${s.cell} ${s.draw}`} /> {t('ничья')}
          </span>
        )}
        {marks.map((c) => (
          <span key={c.id}>
            <i className={`${s.cell} ${s.nth}`} /> {t('{{n}}-я игра', { n: c.nth })} — {fd(c.date)}
          </span>
        ))}
      </div>
      <div className={s.tape}>
        {Y.months.map((m) => (
          <Month key={m.m} m={m} open={open} />
        ))}
      </div>
      {Y.day && (
        <p className={s.fact}>
          {rich(t, 'Игровой день — {{d}}: {{n}} из {{m}} игр.', { d: <b>{t(DAYS[Y.day.d]!)}</b>, n: Y.day.n, m: Y.day.of })}{' '}
          {Y.prevDay &&
            rich(t, 'В {{y}} году — {{d}}: {{n}} из {{m}}.', {
              y: +Y.year - 1,
              d: <b>{t(DAYS[Y.prevDay.d]!)}</b>,
              n: Y.prevDay.n,
              m: Y.prevDay.of,
            })}
        </p>
      )}
      <p className="note">{t('Группа клеток — один вечер. Клетка открывает игру.')}</p>
    </Panel>
  );
}

function Peak({ v, label, r, tone, open, one }: { v: ReactNode; label: string; r: RecVal; tone?: string | undefined; open: Open; one?: boolean }) {
  const { t } = useTranslation();
  const range = !one && r.from && r.from.date !== r.date ? `${fd(r.from.date)} – ${fd(r.date)}` : fd(r.date);
  return (
    <div className={s.peak}>
      <span className={`${s.big} ${tone ?? ''}`}>{v}</span>
      <span className={s.what}>{label}</span>
      <button type="button" className={s.date} title={t('Открыть игру')} onClick={() => open(!one && r.from ? r.from.id : r.id)}>
        {range}
      </button>
    </div>
  );
}

function Peaks({ Y, open }: { Y: YearStats; open: Open }) {
  const { t } = useTranslation();
  const { winStreak: w, perfect: p, weekStreak: k, loseStreak: l } = Y;
  return (
    <Panel title="Пики года" className="full">
      <div className={s.peaks}>
        {w && <Peak v={w.v} label={t('побед подряд', { count: w.v })} r={w} tone={s.good} open={open} />}
        {p && <Peak v={p.v} label={t('вечеров без поражений', { count: p.v })} r={p} tone={s.good} open={open} one />}
        {k && <Peak v={k.v} label={t('недель подряд с играми', { count: k.v })} r={k} open={open} />}
        {l && <Peak v={l.v} label={t('поражений подряд', { count: l.v })} r={l} tone={s.bad} open={open} />}
      </div>
      {p && <p className="note">{t('Вечер без поражений — от {{n}} игр, указан последний такой.', { n: PERFECT_MIN })}</p>}
    </Panel>
  );
}

function RoleRow({ x, prev }: { x: YearRole; prev: string }) {
  const { t } = useTranslation();
  const a = x.pn ? (x.pw * 100) / x.pn : null;
  const b = x.n ? (x.w * 100) / x.n : null;
  const tone = x.sig > 0 ? s.up : x.sig < 0 ? s.down : '';
  return (
    <div className={`${s.role} ${tone}`} data-role={x.r}>
      <span className={s.rname}>
        <RoleBadge r={x.r} /> {t(RN[x.r])}
      </span>
      <span className={s.track} aria-hidden="true">
        {a != null && b != null && <i className={s.link} style={{ left: Math.min(a, b) + '%', width: Math.abs(a - b) + '%' }} />}
        {a != null && <i className={s.was} style={{ left: a + '%' }} />}
        {b != null && <i className={s.now} style={{ left: b + '%' }} />}
      </span>
      <span className={s.rval}>
        {a != null && (
          <span className={s.old} title={prev}>
            {pct(x.pw, x.pn)} →{' '}
          </span>
        )}
        <b>{pct(x.w, x.n)}</b>
        <small>{t('{{w}} из {{n}}', { w: x.w, n: x.n })}</small>
      </span>
    </div>
  );
}

function Roles({ Y }: { Y: YearStats }) {
  const { t } = useTranslation();
  const prev = String(+Y.year - 1);
  return (
    <Panel title="Победы на каждой роли" className="full">
      {Y.prev && (
        <div className={s.legend}>
          <span>
            <i className={`${s.dot} ${s.dwas}`} /> {prev}
          </span>
          <span>
            <i className={`${s.dot} ${s.dnow}`} /> {Y.year}
          </span>
        </div>
      )}
      <div className={s.roles}>
        {Y.roles.map((x) => (
          <RoleRow key={x.r} x={x} prev={prev} />
        ))}
      </div>
      {Y.prev && (
        <p className="note">
          {t(
            Y.roles.some((x) => x.sig)
              ? 'Цветом выделены роли, где разница с прошлым годом заметная. Остальное — в пределах случайности.'
              : 'Разница с прошлым годом на всех ролях пока в пределах случайности.',
          )}
        </p>
      )}
    </Panel>
  );
}

function People({ Y, ctx }: { Y: YearStats; ctx: NickCtx }) {
  const { t } = useTranslation();
  const who = (k: PlayerKey) => (
    <a href={'#' + buildHash('year', Y.year, code(ctx.D, k))} data-notr>
      {name(ctx.D, k)}
    </a>
  );
  if (!Y.top) return null;
  const fresh = Y.fresh ?? [];
  return (
    <Panel title="Люди года" className={s.half ?? ''}>
      <div className={s.person}>
        <span className={s.what}>{t('Человек года')}</span>
        <span className={s.big}>{who(Y.top.k)}</span>
        <span className={s.share} aria-hidden="true">
          <i style={{ width: (Y.top.n * 100) / Y.n + '%' }} />
        </span>
        <span className={s.what}>{t('вместе {{n}} из {{m}} игр', { n: Y.top.n, m: Y.n })}</span>
      </div>
      {fresh.length > 0 && (
        <div className={s.fresh}>
          <p>
            <b className={s.mid}>{fresh.length}</b> {t('новых лиц за столом', { count: fresh.length })}
          </p>
          <ul>
            {fresh.slice(0, FRESH).map((p) => (
              <li key={String(p.k)}>
                {who(p.k)} <span className="mut">{t('{{count}} игр', { count: p.n })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function Air({ ctx, me, meCode, year }: { ctx: NickCtx; me: PlayerKey; meCode: string; year: string }) {
  const { t } = useTranslation();
  const src = useS('src');
  const st = useVideos((v) => v.st);
  const G = useVideos((v) => v.G);
  const det = useVideos((v) => v.det);
  const full = useVideos((v) => v.full);
  useEffect(() => void loadAllVideos(), []);
  const a = st === 'ok' ? yearAir(ctx, src, me, year, { G }, det) : null;
  if (!a) return null;
  const min = Math.round(a.talk / 60);
  return (
    <Panel title="В эфире">
      <div className={s.air}>
        <div>
          <span className={s.big}>{a.n}</span>
          <span className={s.what}>{t('игр на видео', { count: a.n })}</span>
        </div>
        <div>
          <span className={s.big}>{t('{{n}} ч', { n: Math.round(a.sec / 3600) })}</span>
          <span className={s.what}>{t('записи')}</span>
        </div>
        {full && min > 0 && (
          <div className={s.talk}>
            <span className={`${s.big} ${s.good}`}>
              {min >= 60 ? t('{{h}} ч {{m}} мин', { h: Math.floor(min / 60), m: min % 60 }) : t('{{m}} мин', { m: min })}
            </span>
            <span className={s.what}>{t('длились речи')}</span>
          </div>
        )}
      </div>
      <p className="note">
        <a className={s.more} href={'#' + buildHash('videos', '', meCode)}>
          {t('Видео с играми')}
        </a>
      </p>
    </Panel>
  );
}

export default function YearView({ arg }: ViewProps) {
  const { t } = useTranslation();
  const ctx = useData((d) => d.ctx);
  const { me, meCode } = useRoute();
  const src = useS('src');
  const per = useS('per');
  if (!ctx || me == null) return null;
  const years = yearsOf(ctx, src, me);
  const today = localToday();
  const year = years.includes(arg) ? arg : defaultYear(years, today);
  const Y = year ? yearStats(ctx, src, me, year) : null;
  if (!Y || !year) return <div className="empty">{t('Нет игр')}</div>;
  const open: Open = (id) => {
    // «Игры» слушают фильтр «Период»: если он прячет этот год — показать всё время
    const p = per === 'all' || per === year ? per : 'all';
    if (p !== per) setS({ per: p });
    openGameOf(ctx, { src, per: p }, me, id);
  };
  return (
    <div className="grid">
      <section className={`full ${s.hero}`}>
        <fieldset className="seg" aria-label={t('Год')}>
          {years.map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={y === year}
              className={y === year ? 'on' : undefined}
              onClick={() => navigate(buildHash('year', y, meCode))}
            >
              {y}
            </button>
          ))}
        </fieldset>
        <div className={s.sum}>
          <span className={s.huge}>{Y.n}</span>
          <div>
            <p className={s.lead}>{t('игр за год', { count: Y.n })}</p>
            <p>
              {t('{{count}} вечеров за игрой', { count: Y.evenings })} · {t('{{count}} человек за столом', { count: Y.people })}
            </p>
            <p>
              <b>{t('{{count}} побед за год', { count: Y.w })}</b> · {pct(Y.w, Y.n)}
              {Y.prev && (
                <span className="mut">
                  {' '}
                  ({+year - 1}: {pct(Y.prev.w, Y.prev.n)})
                </span>
              )}
            </p>
            {year === today.slice(0, 4) && <p className="mut">{t('Год ещё идёт.')}</p>}
          </div>
        </div>
      </section>
      <Tape Y={Y} open={open} />
      <Peaks Y={Y} open={open} />
      <Roles Y={Y} />
      <People Y={Y} ctx={ctx} />
      <Air ctx={ctx} me={me} meCode={meCode} year={year} />
    </div>
  );
}
