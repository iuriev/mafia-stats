// Плашка «Есть новые игры — Обновить»: данные сайт качает один раз при открытии страницы, а вкладка бывает открыта
// сутками. Поэтому при возврате на вкладку и раз в 5 минут (пока она на экране) сверяем свои адреса данных
// (window.__DATA__) с dist/version.json — маленький файл с no-cache, базу заново не качаем. Изменились — плашка.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import css from './UpdateBanner.module.css';

export const CHECK_EVERY = 5 * 60e3;
/** Не чаще раза в 30 с: фокус и видимость приходят парой. */
export const MIN_GAP = 30e3;

type Urls = { data?: string; videos?: string; vlist?: string };
export type Fresh = 'games' | 'videos' | null;

/** Что обновилось на сайте по сравнению с открытой вкладкой: игры (data), только видео или ничего. */
export function whatIsNew(cur: Urls | undefined, next: Urls | null): Fresh {
  if (!cur?.data || !next?.data) return null;
  if (next.data !== cur.data) return 'games';
  if (next.vlist !== cur.vlist || next.videos !== cur.videos) return 'videos';
  return null;
}

export function UpdateBanner() {
  const { t } = useTranslation();
  const [fresh, setFresh] = useState<Fresh>(null);
  useEffect(() => {
    const cur = window.__DATA__;
    if (!cur) return; // vite dev и тесты: версий нет
    let last = 0;
    let alive = true;
    const check = async () => {
      if (document.hidden || Date.now() - last < MIN_GAP) return;
      last = Date.now();
      const r = await fetch('/version.json', { cache: 'no-cache' }).catch(() => null);
      const next = r?.ok ? ((await r.json().catch(() => null)) as Urls | null) : null;
      const k = whatIsNew(cur, next);
      if (k && alive) setFresh((was) => (was === 'games' ? was : k));
    };
    const onShow = () => {
      if (!document.hidden) void check();
    };
    const id = setInterval(() => void check(), CHECK_EVERY);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, []);
  if (!fresh) return null;
  return (
    <div className={css.bar} role="status" data-update={fresh}>
      <span>{t(fresh === 'games' ? 'Есть новые игры' : 'Есть новые видео')}</span>
      <button type="button" className="btn sm" onClick={() => location.reload()}>
        {t('Обновить')}
      </button>
    </div>
  );
}
