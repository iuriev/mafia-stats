// «Игры»: карточки игр игрока или всего клуба с фильтрами роль/итог/игрок и «Показать ещё» (старый games()).
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { name } from '../../lib/players';
import { gamePlayers, gamesList, normGres, resultOptions } from '../../lib/stats/games';
import type { Settings } from '../../lib/types';
import { setS, useSettings } from '../../stores/settings';
import { useSel } from '../overview/useSel';
import { takeFocusGame } from './focus';
import { GameCard } from './GameCard';
import css from './Games.module.css';

const MY_ROLE: [string, string][] = [['1', 'Я мирный'], ['2', 'Я шериф'], ['3', 'Я мафия'], ['4', 'Я дон']];
const SCOPE: [string, string][] = [['0', 'Игры игрока'], ['1', 'Все игры клуба']];

export default function Games() {
  const { t } = useTranslation();
  const sel = useSel();
  const S = useSettings((s) => s.S);
  const all = !!S.gall;
  const f = { gall: all, gr: String(S.gr), gres: S.gres, gpl: S.gpl };
  const gres = normGres(f);

  // Старый games() поправлял S.gres при отрисовке — здесь то же, но после неё.
  useEffect(() => {
    if (gres !== S.gres) setS({ gres });
  }, [gres, S.gres]);

  // Переход из «Вечер за вечером»: прокрутить к карточке и обвести её.
  useEffect(() => {
    const id = takeFocusGame();
    if (!id) return;
    const el = document.getElementById('g-' + id);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.style.outline = '3px solid var(--red)';
    }
  }, []);

  if (!sel) return null;
  const { ctx, me } = sel;
  const L = gamesList(sel, f);
  const pls = gamePlayers(sel, all, me, (k) => name(ctx.D, k));
  const ro = resultOptions(all, S.gpl);
  const pick = (patch: Partial<Settings>) => setS({ ...patch, glim: 40 });
  const glim = S.glim;
  return (
    <>
      <div className="row">
        <div className="seg" id="gallSeg">
          {SCOPE.map(([v, l]) => (
            <button
              key={v}
              type="button"
              data-v={v}
              className={(all ? '1' : '0') === v ? 'on' : ''}
              onClick={() => {
                if ((v === '1') !== all) setS({ gall: v === '1', gr: '0', gres: '', gpl: '', glim: 40 });
              }}
            >
              {t(l)}
            </button>
          ))}
        </div>
        {!all && (
          <select id="gr" aria-label={t('Моя роль')} value={String(S.gr)} onChange={(e) => pick({ gr: e.target.value })}>
            <option value="0">{t('Любая моя роль')}</option>
            {MY_ROLE.map(([v, l]) => (
              <option key={v} value={v}>
                {t(l)}
              </option>
            ))}
          </select>
        )}
        <select id="gres" aria-label={t('Итог')} value={gres} onChange={(e) => pick({ gres: e.target.value })}>
          {ro.map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </select>
        <select id="gpl" aria-label={t('Игрок')} value={pls.some((p) => String(p) === S.gpl) ? S.gpl : ''} onChange={(e) => pick({ gpl: e.target.value })}>
          <option value="">{all ? t('Любой игрок') : t('С любым игроком')}</option>
          {pls.map((p) => (
            <option key={String(p)} value={String(p)}>
              {name(ctx.D, p)}
            </option>
          ))}
        </select>
        <span className="mut">{t('{{count}} игр', { count: L.length })}</span>
      </div>
      <div className={css.gcards}>
        {L.length ? L.slice(0, glim).map((g) => <GameCard key={g.id} g={g} me={me} D={ctx.D} />) : <div className="empty">{t('Нет игр под эти фильтры')}</div>}
      </div>
      {L.length > glim && (
        <div className="row" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" id="more" onClick={() => setS({ glim: glim + 40 })}>
            {t('Показать ещё')} {Math.min(40, L.length - glim)}
          </button>
          <span className="mut">
            {t('показано')} {glim} {t('из')} {L.length}
          </span>
        </div>
      )}
    </>
  );
}
