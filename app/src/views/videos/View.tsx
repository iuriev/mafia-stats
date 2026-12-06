// «Видео с играми» (публичный раздел): игры выбранного игрока, у которых есть видео, — его речи с таймкодами,
// кнопка «Игра с начала», ссылка на разбор и «Стол и итог». Перенос videos()/vdTable() из site/private.js.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GameTitle, RoleBadge } from '../../components/bits';
import { useRoute } from '../../hooks/useRoute';
import { fd, RN, team } from '../../lib/format';
import { makeKey, name } from '../../lib/players';
import { buildHash } from '../../lib/route';
import { selectGames } from '../../lib/select';
import { dupPairs, mafiaSlots, playerVideos, vdFin, vdStage, type PlayerVideo } from '../../lib/stats/videos';
import type { Game, PlayerKey } from '../../lib/types';
import { useData } from '../../stores/data';
import { useS } from '../../stores/settings';
import { loadVideos, useVideos } from '../../stores/videos';
import type { ViewProps } from '../registry';
import { StartRow, TimeBtn, VideoDialog } from './player';
import css from './Videos.module.css';

const STEP = 30;
const teamColor = (r: number) => (r >= 3 ? 'var(--blk)' : r === 2 ? 'var(--gold)' : 'var(--red)');

/** «Стол и итог»: кто где сидел, роли, баллы; итог игры и финал. */
export function GameTable({ g, fin, me }: { g: Game; fin: string; me: PlayerKey }) {
  const { t } = useTranslation();
  const D = useData((s) => s.D)!;
  const f = vdFin(fin, t);
  const res = (g.win === 1 ? t('победа города') : g.win === 2 ? t('победа мафии') : t('ничья')) + (f ? ' · ' + f : '');
  return (
    <details className={css.vdg}>
      <summary>
        {t('Стол и итог')}: <b style={{ color: g.win === 2 ? 'var(--blk)' : 'var(--red)' }}>{res}</b>
        <span className="mut">
          {' '}
          · {t('мафия')} {mafiaSlots(g)}
        </span>
      </summary>
      {g.seats.map((s, i) => (
        <div key={i} className={'st' + (s.k === me ? ' me' : '')}>
          <span className="mut">{i + 1}</span>
          <RoleBadge r={s.r} />
          <span>
            <span data-notr>{name(D, s.k)}</span>
            {s.fk ? (
              <>
                {' '}
                <span className="fk" title={t('Убит первым')}>
                  {t('ПУ')}
                  {s.bm != null ? <> · ЛХ {s.bm}</> : null}
                </span>
              </>
            ) : null}
          </span>
          <span className="p">
            {s.pts != null ? s.pts + ' / ' : ''}
            {s.ex}
          </span>
        </div>
      ))}
    </details>
  );
}

function Card({ x, me, meCode }: { x: PlayerVideo; me: PlayerKey; meCode: string }) {
  const { t } = useTranslation();
  const { g, v, vid, sp } = x;
  const won = team(g.role) === g.win;
  const f = vdFin(v[5], t);
  return (
    <article className="gc vdc" style={{ borderTopColor: teamColor(g.role) }}>
      <h3>
        <span>
          <GameTitle g={g} /> · {t('слот')} {g.mi + 1}
        </span>
        <span className="mut">
          {fd(g.date)} · {t(RN[g.role])} · {won ? t('победа') : t('поражение')}
          {f ? ' · ' + f : ''}
        </span>
      </h3>
      <StartRow vid={v[0]} t={v[1]}>
        {v[4] ? (
          <a className={'btn sm ' + css.vda} href={'#' + buildHash('analysis', vid, meCode)}>
            {t('Разбор игры')} →
          </a>
        ) : null}
      </StartRow>
      {!v[3] ? (
        <p className={'mut ' + css.vdn}>{t('Речи ещё не размечены.')}</p>
      ) : sp.length ? (
        <ul className={css.vdl}>
          {sp.map((s, i) => {
            const st = vdStage(s, t);
            return (
              <li key={i}>
                <TimeBtn vid={v[0]} t={s[1]} />
                <span data-notr>
                  {st ? (
                    <>
                      <b className={css.vds}>{st}</b>{' '}
                    </>
                  ) : null}
                  {s[4]}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={'mut ' + css.vdn}>{t('Речей не нашлось — возможно, убит в первую ночь.')}</p>
      )}
      <GameTable g={g} fin={v[5]} me={me} />
    </article>
  );
}

export default function VideosView(_: ViewProps) {
  const { t } = useTranslation();
  const { me, meCode } = useRoute();
  const ctx = useData((s) => s.ctx);
  const src = useS('src');
  const per = useS('per');
  const db = useVideos();
  const [lim, setLim] = useState(STEP);
  useEffect(() => void loadVideos(), []);

  const sel = ctx && me != null ? selectGames(ctx.D, makeKey(ctx), { src, per }, me) : null;
  const L = useMemo(() => (sel && db.st === 'ok' ? playerVideos(sel.M, db, dupPairs(ctx!.D)) : []), [sel, db, ctx]);

  if (db.st === 'idle' || db.st === 'loading') return <div className="loading">{t('Загружаю видео…')}</div>;
  if (db.st === 'err' || !ctx || !sel || me == null)
    return (
      <div className="pan">
        <p style={{ margin: 0 }}>{t('Не удалось загрузить базу видео. Обнови страницу.')}</p>
      </div>
    );
  const withSp = L.filter((x) => x.v[3]).length;
  const head = (
    <div className="pan full">
      <p className="mut" style={{ margin: 0 }}>
        {t(
          'Игр {{name}} с видео: {{n}} из {{total}}, речи размечены в {{sp}}. Нажми на время — видео откроется с этого места. Описания речей сделаны автоматически по записи игры и могут ошибаться. «Стол и итог» под карточкой — кто где сидел и кто выиграл.',
          { name: name(ctx.D, me), n: L.length, total: sel.M.length, sp: withSp },
        )}
      </p>
    </div>
  );
  if (!L.length)
    return (
      <div className="grid">
        {head}
        <div className="pan full">
          <p className="empty">{t('Видео с играми этого игрока пока нет.')}</p>
        </div>
      </div>
    );
  return (
    <div className="grid">
      {head}
      <div className={css.vdcards + ' full'}>
        {L.slice(0, lim).map((x) => (
          <Card key={x.g.id} x={x} me={me} meCode={meCode} />
        ))}
      </div>
      {L.length > lim && (
        <div className="full" style={{ textAlign: 'center' }}>
          <button type="button" className="btn ghost" id="vdMore" onClick={() => setLim(lim + STEP)}>
            {t('Показать ещё')} ({L.length - lim})
          </button>
        </div>
      )}
      <VideoDialog />
    </div>
  );
}
