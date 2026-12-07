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
import { useS } from '../stores/settings';
import { FilterGroups } from './Filters';
import { PlayerPicker } from './PlayerPicker';

export function Topbar() {
  const { t } = useTranslation();
  const { tab, arg, me } = useRoute();
  const ctx = useData((s) => s.ctx);
  const src = useS('src');
  const per = useS('per');
  const mobile = useIsMobile();

  let sub = t('Загружаю данные…');
  const pair = ctx && me != null && tab === 'compare' ? cmpPlayers(ctx, arg, me) : null;
  if (ctx && pair?.B != null) {
    // «Сравнение» пары: фильтры не действуют, слева не обязательно игрок сайта
    sub = t('{{a}} и {{b}}: все игры imafia и fiim, без фильтров', { a: name(ctx.D, pair.A), b: name(ctx.D, pair.B) });
  } else if (ctx && me != null) {
    const { A, M } = selectGames(ctx.D, makeKey(ctx), { src, per }, me);
    const nm = name(ctx.D, me);
    sub = M.length
      ? `${nm}: ${t('{{count}} игр', { count: M.length })} · ${t('игр клуба:')} ${A.length} · ${fd(M[0]!.date)} – ${fd(M.at(-1)!.date)}`
      : `${nm}: ${t('нет игр в этом фильтре')} · ${t('игр клуба:')} ${A.length}`;
  }
  return (
    <header className="topbar">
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
        <div className="filters">
          {!mobile && (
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
