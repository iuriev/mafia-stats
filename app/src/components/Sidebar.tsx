// Боковое меню: бренд, бургер (мобильный), разделы игрока/клуба/приватные, «Настройки», вход/выход.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useIsMobile';
import { useRoute } from '../hooks/useRoute';
import { fd } from '../lib/format';
import { name } from '../lib/players';
import { buildHash, navTab, type Tab } from '../lib/route';
import { useData } from '../stores/data';
import { useUi } from '../stores/ui';
import { FilterSummary } from './Filters';
import { PlayerPicker } from './PlayerPicker';

const ME_TABS: [Tab, string][] = [
  ['overview', 'Обзор'],
  ['first-night', 'Первая ночь'],
  ['rivals', 'Соперники'],
  ['compare', 'Сравнение'],
  ['seats', 'Рассадка'],
  ['games', 'Игры'],
  ['viz', 'Визуализации'],
  ['videos', 'Видео с играми'],
];
const PRIV_TABS: [Tab, string][] = [
  ['year', 'Как прошёл год'],
  ['forecast', 'Подготовка к игре'],
  ['ask', 'Спросить'],
  ['nicks', 'Ники игроков'],
];

export function Sidebar({ onAuth }: { onAuth: () => void }) {
  const { t } = useTranslation();
  const { tab, me, meCode } = useRoute();
  const D = useData((s) => s.D);
  const owner = useData((s) => s.OWNER);
  const mobile = useIsMobile();
  const navOpen = useUi((s) => s.navOpen);
  const setNav = useUi((s) => s.setNav);
  const burger = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const on = navTab(tab);

  useEffect(() => {
    if (!navOpen) return;
    const id = setTimeout(() => closeBtn.current?.focus(), 50);
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNav(false);
        burger.current?.focus();
      }
    };
    document.addEventListener('keydown', esc);
    return () => {
      clearTimeout(id);
      document.removeEventListener('keydown', esc);
    };
  }, [navOpen, setNav]);

  const meName = D && me != null ? name(D, me) : '';
  const link = (tb: Tab, label: string, cls?: string) => (
    <a
      key={tb}
      href={'#' + buildHash(tb, '', meCode)}
      className={[cls, on === tb ? 'on' : ''].filter(Boolean).join(' ') || undefined}
      onClick={() => setNav(false)}
    >
      <span className="dot"></span>
      {t(label)}
    </a>
  );
  return (
    <aside className="side">
      <button
        type="button"
        className="burger"
        id="burger"
        ref={burger}
        aria-label={t('Открыть меню')}
        aria-expanded={navOpen}
        aria-controls="nav"
        onClick={() => setNav(!navOpen)}
      >
        <span></span>
        <span></span>
        <span></span>
      </button>
      <div className="brand">
        {t('Мафия')}
        <small id="brandSub">
          {meName ? (
            <>
              <span data-notr>{meName}</span> · {t('статистика игр')}
            </>
          ) : (
            t('статистика игр')
          )}
        </small>
      </div>
      <nav className="nav" id="nav">
        <div className="navtop">
          <b>{t('Меню')}</b>
          <button
            type="button"
            className="navx"
            id="navClose"
            ref={closeBtn}
            aria-label={t('Закрыть меню')}
            onClick={() => {
              setNav(false);
              burger.current?.focus();
            }}
          >
            ×
          </button>
        </div>
        <div className="navf" id="navF">
          {mobile && <PlayerPicker />}
        </div>
        <div className="nsec" id="navMe">
          {meName || t('Игрок')}
        </div>
        {ME_TABS.map(([tb, l]) => link(tb, l))}
        <div className="nsec club">{t('Клуб')}</div>
        {link('club', 'Игроки и рейтинг', 'cl')}
        {link('evening', 'Карточка вечера', 'cl')}
        {owner && (
          <>
            <div className="nsec priv" id="navPriv">
              <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z"
                />
              </svg>
              {t('Приватное')}
              <small>{t('только ты')}</small>
            </div>
            {PRIV_TABS.map(([tb, l]) => link(tb, l, 'pv'))}
          </>
        )}
        <a href={'#' + buildHash('settings', '', meCode)} className={'st' + (on === 'settings' ? ' on' : '')} onClick={() => setNav(false)}>
          <svg className="sti" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <span className="stt">
            {t('Настройки')}
            <FilterSummary />
          </span>
        </a>
        <button type="button" className="authbtn" id="authBtn" onClick={onAuth}>
          {owner ? t('Выйти') : t('Войти')}
        </button>
      </nav>
      <div className="navbg" id="navbg" aria-hidden="true" onClick={() => setNav(false)}></div>
      <div className="sidefoot" id="foot">
        {D ? `${t('imafia.org, fiim.world и emotion.games · данные на')} ${fd(D.updated)}` : t('imafia.org, fiim.world и emotion.games')}
      </div>
    </aside>
  );
}
