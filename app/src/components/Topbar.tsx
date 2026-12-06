// Шапка: заголовок вкладки (с метками «Клуб»/«Приватно»), подзаголовок и фильтры (на десктопе).
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useIsMobile';
import { useRoute } from '../hooks/useRoute';
import { fd } from '../lib/format';
import { makeKey, name } from '../lib/players';
import { isPriv, TITLES } from '../lib/route';
import { selectGames } from '../lib/select';
import { useData } from '../stores/data';
import { useS } from '../stores/settings';
import { FilterGroups } from './Filters';
import { PlayerPicker } from './PlayerPicker';

export function Topbar() {
  const { t } = useTranslation();
  const { tab, me } = useRoute();
  const ctx = useData((s) => s.ctx);
  const src = useS('src');
  const per = useS('per');
  const mobile = useIsMobile();

  let sub = t('Загружаю данные…');
  if (ctx && me != null) {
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
            {tab === 'club' && <span className="clubhead">{t('Клуб')}</span>}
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
