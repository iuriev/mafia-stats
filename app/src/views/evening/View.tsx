// «Карточка вечера» (#evening.<дата>[-<стол>]): итоги стола вечера imafia (два стола — две карточки) — картинка для Telegram (ru/uk, собирается при сборке:
// /og/evening/<дата>-<язык>.png), ссылка /e/<дата>[/uk] с og-превью, места вечера и интересные факты.
// Без даты — последний вечер. Выборка не зависит от фильтров: вечер целиком, факты — по всей истории клуба.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { useRoute } from '../../hooks/useRoute';
import { fd } from '../../lib/format';
import { makeKey, name } from '../../lib/players';
import { buildHash } from '../../lib/route';
import { selectGames } from '../../lib/select';
import { evening, eveningDates, factText } from '../../lib/stats/evcard';
import type { Lang } from '../../i18n';
import { useData } from '../../stores/data';
import { replaceHash } from '../../stores/route';
import type { ViewProps } from '../registry';
import css from './Evening.module.css';

/** Ссылка для Telegram: Worker отдаёт по ней og-картинку вечера. */
export const shareUrl = (origin: string, date: string, lang: Lang) => `${origin}/e/${date}${lang === 'uk' ? '/uk' : ''}`;
export const cardSrc = (date: string, lang: Lang) => `/og/evening/${date}-${lang}.png`;

type St = 'idle' | 'done' | 'fail';

/** Роли по номеру (1–4). */
export const ROLES = ['Мирный', 'Шериф', 'Мафия', 'Дон'] as const;

/** Доп со знаком: +0.4, −0.3, 0 → «—». */
export const signed = (x: number) => (x > 0 ? '+' + x : x < 0 ? '−' + -x : '—');

export default function EveningView({ arg }: ViewProps) {
  const { t, i18n } = useTranslation();
  const { me, meCode } = useRoute();
  const ctx = useData((s) => s.ctx);
  const [lang, setLang] = useState<Lang>(i18n.language === 'uk' ? 'uk' : 'ru');
  const [st, setSt] = useState<St>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const sel = ctx ? selectGames(ctx.D, makeKey(ctx), { src: 'all', per: 'all' }, ctx.D.ME) : null;
  const A = sel?.A ?? [];
  const dates = eveningDates(A);
  // без даты — последний вечер; голая дата вечера с двумя столами — стол выбранного игрока
  const ev = sel && (arg || dates.length) ? evening(A, arg || dates.at(-1)!, me ?? undefined) : null;
  const id = ev?.id;
  // показать карточку под её постоянным адресом
  useEffect(() => {
    if (id && id !== arg) replaceHash(buildHash('evening', id, meCode));
  }, [arg, id, meCode]);
  if (!ctx) return null;
  const href = (d: string) => '#' + buildHash('evening', d, meCode);

  if (!ev)
    return (
      <div className="grid">
        <div className="pan full">
          <p className="empty">{t('Вечера с такой датой нет.')}</p>
          {dates.length > 0 && (
            <a className="btn ghost sm" href={href(dates.at(-1)!)}>
              {t('Последний вечер')}
            </a>
          )}
        </div>
      </div>
    );

  const nm = (k: Parameters<typeof name>[1]) => name(ctx.D, k);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl(location.origin, ev.id, lang));
      setSt('done');
    } catch {
      setSt('fail');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSt('idle'), 1800);
  };
  const players = ev.rows.length;

  return (
    <div className={`grid ${css.layout}`}>
      <div className={`pan ${css.cardPan}`}>
        <nav className={css.nav} aria-label={t('Другие вечера')}>
          {ev.prev ? (
            <a className="btn ghost sm" href={href(ev.prev)} rel="prev">
              ← {fd(ev.prev)}
            </a>
          ) : (
            <span />
          )}
          <h2 className={css.head}>{t('Вечер {{d}}', { d: fd(ev.date) })}</h2>
          {ev.next ? (
            <a className="btn ghost sm" href={href(ev.next)} rel="next">
              {fd(ev.next)} →
            </a>
          ) : (
            <span />
          )}
        </nav>
        {ev.tables.length > 1 && (
          <nav className={`seg ${css.tables}`} aria-label={t('Столы вечера')}>
            {ev.tables.map((x, i) => (
              <a key={x} href={href(x)} className={x === ev.id ? 'on' : undefined} aria-current={x === ev.id ? 'page' : undefined}>
                {t('Стол {{n}}', { n: i + 1 })}
              </a>
            ))}
          </nav>
        )}
        <p className="mut">
          {t('{{count}} игр', { count: ev.games.length })} · {t('{{count}} игроков', { count: players })} · {t('город')} {ev.city} : {ev.maf} {t('мафия')}
        </p>
        <img
          className={css.card}
          src={cardSrc(ev.id, lang)}
          width={1080}
          height={1920}
          alt={ev.table ? t('Карточка вечера {{d}}, стол {{n}}', { d: fd(ev.date), n: ev.table }) : t('Карточка вечера {{d}}', { d: fd(ev.date) })}
        />
        <div className={css.acts}>
          <fieldset className="seg" aria-label={t('Язык карточки')} data-notr>
            {(
              [
                ['ru', 'Рус'],
                ['uk', 'Укр'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" className={lang === v ? 'on' : undefined} aria-pressed={lang === v} onClick={() => setLang(v)}>
                {l}
              </button>
            ))}
          </fieldset>
          <button type="button" className="btn sm" onClick={() => void copy()}>
            {st === 'done' ? t('Ссылка скопирована') : st === 'fail' ? t('Не удалось скопировать') : t('Скопировать ссылку')}
          </button>
          <a className="btn ghost sm" href={cardSrc(ev.id, lang)} download={`evening-${ev.id}-${lang}.png`}>
            {t('Скачать картинку')}
          </a>
        </div>
        <p className="note">{t('Картинку можно скачать для сторис Instagram, а ссылку отправить в Telegram: в сообщении появится эта картинка.')}</p>
      </div>

      <Panel title="Места вечера">
        <div className="scroll">
          <table className={css.tbl}>
            <thead>
              <tr>
                <th>{t('Место')}</th>
                <th className={css.left}>{t('Игрок')}</th>
                <th>{t('Баллы')}</th>
                <th>{t('Побед')}</th>
                <th>{t('Дополнительные баллы')}</th>
              </tr>
            </thead>
            <tbody>
              {ev.rows.map((r) => (
                <tr key={String(r.k)} className={r.place === 1 ? css.mvp : undefined}>
                  <td>{r.place}</td>
                  <td className={css.left} data-notr>
                    {nm(r.k)}
                  </td>
                  <td>{r.pts}</td>
                  <td>
                    {r.wins}/{r.games}
                  </td>
                  <td>{signed(r.ex)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">{t('Баллы imafia за вечер: основные и дополнительные. Первое место — MVP вечера.')}</p>
      </Panel>

      <Panel title="Победы по ролям">
        <div className="scroll">
          <table className={css.tbl}>
            <thead>
              <tr>
                <th className={css.left}>{t('Игрок')}</th>
                {ROLES.map((r) => (
                  <th key={r}>{t(r)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ev.rows.map((r) => (
                <tr key={String(r.k)}>
                  <td className={css.left} data-notr>
                    {nm(r.k)}
                  </td>
                  {r.roles.map(([w, n], i) => (
                    <td key={ROLES[i]}>{n ? `${w}/${n}` : '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">{t('Побед из сыгранных в каждой роли за вечер.')}</p>
      </Panel>

      {ev.facts.length > 0 && (
        <Panel title="Интересное за вечер">
          <ul className={css.facts}>
            {ev.facts.map((f, i) => {
              const x = factText(f, t, nm);
              return (
                <li key={i}>
                  <span className={css.flab}>{x.label}</span>
                  <span>
                    <b data-notr>{x.who}</b> — {x.value}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
