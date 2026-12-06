// «Разбор игры» (публичный раздел, #analysis.<id игры>-<код игрока>): сводка, решающий момент, оценка каждого
// игрока по его настоящей роли и ход игры с таймкодами. Перенос analysis() из site/private.js.
// Заголовки панелей «Игроки» и «Ход игры» переводит Panel (ключи — в uk.json рядом).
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
import { loadVideos, useVideos } from '../../stores/videos';
import type { ViewProps } from '../registry';
import { StartRow, TimeBtn, VideoDialog } from '../videos/player';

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
  useEffect(() => void loadVideos(), []);
  const g = useMemo(() => (ctx ? analysisGame(ctx.D, makeKey(ctx), arg) : null), [ctx, arg]);

  if (st === 'idle' || st === 'loading') return <div className="loading">{t('Загружаю разбор…')}</div>;
  const back = (
    <a className="btn ghost sm" href={'#' + buildHash('videos', '', meCode)}>
      ← {t('К видео с играми')}
    </a>
  );
  const A = v?.[4];
  if (st === 'err' || !v || !A || !g || !ctx)
    return (
      <div className="grid">
        <div className="pan full">
          {back}
          <p className="empty">{st === 'err' ? t('Не удалось загрузить базу видео. Обнови страницу.') : t('Разбора этой игры пока нет.')}</p>
        </div>
      </div>
    );
  const vid = v[0];
  const sp = v[3] || [];
  const res = g.win === 1 ? t('Победа города') : g.win === 2 ? t('Победа мафии') : t('Ничья');
  return (
    <div className="grid">
      <div className="pan full anh">
        {back}
        <h2>
          <GameTitle g={g} /> · {fd(g.date)}
        </h2>
        <p className="anres">
          <b style={{ color: g.win === 2 ? 'var(--blk)' : 'var(--red)' }}>{res}</b>{' '}
          <span className="mut">
            · {t('мафия')}: {mafiaSlots(g)}
          </span>
        </p>
        <StartRow vid={vid} t={v[1]} />
        <p className="ansum" data-notr>
          {A.sum}
        </p>
        {A.key && (
          <p className="ankey">
            <b>{t('Решающий момент')}:</b> {A.key[0] != null && <TimeBtn vid={vid} t={A.key[0]} />} <span data-notr>{A.key[1]}</span>
          </p>
        )}
      </div>
      <Panel title="Игроки" className="full">
        <p className="mut ann">
          {t('▲ помог своей команде · ▼ навредил · ✓/✗ — верно или ошибочно прочитал стол. Разбор сделан автоматически по субтитрам и настоящим ролям и может ошибаться.')}
        </p>
        <ul className="anpl">
          {A.pl.map(([slot, gr, text]) => {
            const s = g.seats[slot - 1];
            if (!s) return null;
            const G = GR[String(gr)] ?? GR[0]!;
            const times = sp.filter((x) => x[0] === slot);
            return (
              <li key={slot} className={'anp' + (s.k === me ? ' me' : '')} style={{ borderLeftColor: col(s.r) }}>
                <div className="anph">
                  <span className="ans">{slot}</span>
                  <b data-notr>{name(ctx.D, s.k)}</b>
                  <span className="anr" style={{ color: col(s.r) }}>
                    {t(RN[s.r])}
                  </span>
                  {s.ex ? (
                    <span className="mut">
                      {s.ex > 0 ? '+' : ''}
                      {s.ex}
                    </span>
                  ) : null}
                  <span className={'ang ' + G[2]} title={t(G[1])} aria-label={t(G[1])}>
                    {G[0]}
                  </span>
                </div>
                <p data-notr>{text}</p>
                {times.length > 0 && (
                  <div className="ant">
                    <span className="mut">{t('Речи')}:</span>
                    {times.map((x, i) => (
                      <TimeBtn key={i} vid={vid} t={x[1]} cls="vdt sm" />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title="Ход игры" className="full">
        <ul className="vdl">
          {A.tl.map(([tm, stg, text], i) => (
            <li key={i}>
              {tm != null ? <TimeBtn vid={vid} t={tm} /> : <span className="vdt nt"></span>}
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
