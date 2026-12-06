// «Разбор игры» (публичный раздел, #analysis.<id игры>-<код игрока>): сводка, решающий момент, оценка каждого
// игрока по его настоящей роли и ход игры с таймкодами. Перенос analysis() из site/private.js.
// Заголовки панелей «Игроки» и «Ход игры» переводит Panel (ключи — в uk.json рядом).
// Игра — из лёгкого списка базы видео, разбор и речи — из файла игры (loadGame).
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { GameTitle } from '../../components/bits';
import { Panel } from '../../components/Panel';
import { useRoute } from '../../hooks/useRoute';
import { fd, RN } from '../../lib/format';
import { makeKey, name } from '../../lib/players';
import { buildHash } from '../../lib/route';
import { analysisGame, mafiaSlots } from '../../lib/stats/videos';
import { useData } from '../../stores/data';
import { loadGame, loadVideos, useVideos } from '../../stores/videos';
import type { ViewProps } from '../registry';
import { StartRow, TimeBtn, VideoDialog } from '../videos/player';
import vcss from '../videos/Videos.module.css';
import css from './Analysis.module.css';

const col = (r: number) => (r >= 3 ? 'var(--blk)' : r === 2 ? 'var(--gold)' : 'var(--red)');
/** Оценка игрока: знак, подсказка, класс. */
const GR: Record<string, [string, string, string]> = {
  1: ['▲', 'помог своей команде', 'up'],
  '-1': ['▼', 'навредил своей команде', 'dn'],
  0: ['•', 'без заметного влияния', 'mid'],
};

export default function AnalysisView({ arg }: ViewProps) {
  const { t } = useTranslation();
  const { me, meCode } = useRoute();
  const ctx = useData((s) => s.ctx);
  const st = useVideos((s) => s.st);
  const v = useVideos((s) => s.G[arg]);
  const d = useVideos((s) => s.det[arg]);
  useEffect(() => void loadVideos().then(() => loadGame(arg)), [arg]);
  const g = useMemo(() => (ctx ? analysisGame(ctx.D, makeKey(ctx), arg) : null), [ctx, arg]);

  const back = (
    <a className="btn ghost sm" href={'#' + buildHash('videos', '', meCode)}>
      ← {t('К видео с играми')}
    </a>
  );
  const has = st === 'ok' && !!v?.[4];
  if (st === 'idle' || st === 'loading' || (has && (d === undefined || d === 'loading'))) return <div className="loading">{t('Загружаю разбор…')}</div>;
  const A = typeof d === 'object' ? d[1] : null;
  if (st === 'err' || d === 'err' || !v || !A || !g || !ctx)
    return (
      <div className="grid">
        <div className="pan full">
          {back}
          {st === 'err' ? (
            <p className="empty">{t('Не удалось загрузить базу видео. Обнови страницу.')}</p>
          ) : d === 'err' ? (
            <p className="empty">
              {t('Не удалось загрузить разбор.')}{' '}
              <button type="button" className="btn ghost sm" onClick={() => void loadGame(arg)}>
                {t('Повторить')}
              </button>
            </p>
          ) : (
            <p className="empty">{t('Разбора этой игры пока нет.')}</p>
          )}
        </div>
      </div>
    );
  const vid = v[0];
  const sp = (typeof d === 'object' && d[0]) || [];
  const res = g.win === 1 ? t('Победа города') : g.win === 2 ? t('Победа мафии') : t('Ничья');
  return (
    <div className="grid">
      <div className={'pan full ' + css.anh}>
        {back}
        <h2>
          <GameTitle g={g} /> · {fd(g.date)}
        </h2>
        <p className={css.anres}>
          <b style={{ color: g.win === 2 ? 'var(--blk)' : 'var(--red)' }}>{res}</b>{' '}
          <span className="mut">
            · {t('мафия')}: {mafiaSlots(g)}
          </span>
        </p>
        <StartRow vid={vid} t={v[1]} />
        <p className={css.ansum} data-notr>
          {A.sum}
        </p>
        {A.key && (
          <p className={css.ankey}>
            <b>{t('Решающий момент')}:</b> {A.key[0] != null && <TimeBtn vid={vid} t={A.key[0]} />} <span data-notr>{A.key[1]}</span>
          </p>
        )}
      </div>
      <Panel title="Игроки" className="full">
        <p className={'mut ' + css.ann}>
          {t(
            '▲ помог своей команде · ▼ навредил · ✓/✗ — верно или ошибочно прочитал стол. Разбор сделан автоматически по субтитрам и настоящим ролям и может ошибаться.',
          )}
        </p>
        <ul className={css.anpl}>
          {A.pl.map(([slot, gr, text]) => {
            const s = g.seats[slot - 1];
            if (!s) return null;
            const G = GR[String(gr)] ?? GR[0]!;
            const times = sp.filter((x) => x[0] === slot);
            return (
              <li key={slot} className={css.anp + (s.k === me ? ' ' + css.me : '')} data-me={s.k === me ? '' : undefined} style={{ borderLeftColor: col(s.r) }}>
                <div className={css.anph}>
                  <span className={css.ans}>{slot}</span>
                  <b data-notr>{name(ctx.D, s.k)}</b>
                  <span className={css.anr} style={{ color: col(s.r) }}>
                    {t(RN[s.r])}
                  </span>
                  {s.ex ? (
                    <span className="mut">
                      {s.ex > 0 ? '+' : ''}
                      {s.ex}
                    </span>
                  ) : null}
                  <span className={css.ang + ' ' + css[G[2]]} role="img" title={t(G[1])} aria-label={t(G[1])}>
                    {G[0]}
                  </span>
                </div>
                <p data-notr>{text}</p>
                {times.length > 0 && (
                  <div className={css.ant}>
                    <span className="mut">{t('Речи')}:</span>
                    {times.map((x, i) => (
                      <TimeBtn key={i} vid={vid} t={x[1]} sm />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title="Ход игры" className="full">
        <ul className={vcss.vdl}>
          {A.tl.map(([tm, stg, text], i) => (
            <li key={i}>
              {tm != null ? <TimeBtn vid={vid} t={tm} /> : <span className={vcss.vdt + ' ' + vcss.nt}></span>}
              <span data-notr>
                {stg ? <b>{stg}. </b> : null}
                {text}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <VideoDialog />
    </div>
  );
}
