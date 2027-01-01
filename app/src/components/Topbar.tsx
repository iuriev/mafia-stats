// Шапка: заголовок вкладки (с метками «Клуб»/«Приватно»), подзаголовок и фильтры (на десктопе).
// Подзаголовок — игры игрока сайта в фильтре; в «Сравнении» пары — кто с кем (фильтры там не действуют).
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useIsMobile';
import { useRoute } from '../hooks/useRoute';
import { fd } from '../lib/format';
import { cmpPlayers, makeKey, name } from '../lib/players';
import { isPriv, TITLES } from '../lib/route';
import { selectGames } from '../lib/select';
import { useData } from '../stores/data';
import { setS, useS } from '../stores/settings';
import { FilterGroups } from './Filters';
import { PlayerPicker } from './PlayerPicker';

export function Topbar() {
  const { t } = useTranslation();
  const { tab, arg, me } = useRoute();
  const ctx = useData((s) => s.ctx);
  const src = useS('src');
  const per = useS('per');
  const mobile = useIsMobile();
  // свернуть можно только на компьютере: на телефоне шапка не липкая, а фильтры — в боковом меню
  const folded = !!useS('tbc') && !mobile;

  let sub = t('Загружаю данные…');
  const pair = ctx && me != null && tab === 'compare' ? cmpPlayers(ctx, arg, me) : null;
  if (ctx && pair?.B != null) {
    // «Сравнение» пары: фильтры не действуют, слева не обязательно игрок сайта
    sub = t('{{a}} и {{b}}: все игры, без фильтра периода', { a: name(ctx.D, pair.A), b: name(ctx.D, pair.B) });
  } else if (ctx && me != null && tab === 'year') {
    sub = `${name(ctx.D, me)}: ${t('итоги года, фильтр периода здесь не действует')}`;
  } else if (ctx && me != null) {
    const { A, M } = selectGames(ctx.D, makeKey(ctx), { src, per }, me);
    const nm = name(ctx.D, me);
    sub = M.length
      ? `${nm}: ${t('{{count}} игр', { count: M.length })} · ${t('игр клуба:')} ${A.length} · ${fd(M[0]!.date)} – ${fd(M.at(-1)!.date)}`
      : `${nm}: ${t('нет игр в этом фильтре')} · ${t('игр клуба:')} ${A.length}`;
  }
  return (
    <header className={folded ? 'topbar folded' : 'topbar'}>
      <div className="bar-in">
        <div>
          <h1 id="title">
            {(tab === 'club' || tab === 'evening') && <span className="clubhead">{t('Клуб')}</span>}
            {isPriv(tab) && <span className="pvhead">{t('Приватно')}</span>}
            {t(TITLES[tab])}
          </h1>
          <div className="sub" id="sub">
            {sub}
          </div>
        </div>
        {!mobile && (
          <button
            type="button"
            className="tb-fold"
            aria-expanded={!folded}
            aria-label={folded ? t('Развернуть шапку') : t('Свернуть шапку')}
            title={folded ? t('Развернуть шапку') : t('Свернуть шапку')}
            onClick={() => setS({ tbc: !folded })}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <div className="filters">
          {!mobile && !folded && (
            <>
              <PlayerPicker />
              <FilterGroups />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
