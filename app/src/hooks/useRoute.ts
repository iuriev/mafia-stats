// Маршрут из хэша (поведение render() в site/index.html): вкладка, аргумент, выбранный игрок ME,
// канонизация адреса, сброс выбора при смене игрока, прокрутка наверх при смене вкладки.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { code, fromCode, resolveMe } from '../lib/players';
import { buildHash, isPriv, parseHash, resolveTab, type Tab } from '../lib/route';
import type { PlayerKey } from '../lib/types';
import { useData } from '../stores/data';
import { replaceHash, useHash } from '../stores/route';
import { setS, useS } from '../stores/settings';
import { useUi } from '../stores/ui';
import { useRegistry } from '../views/registry';
import { useIsMobile } from './useIsMobile';

/** Текущий хэш без # (стор stores/route.ts). */
export function useHashRoute(): string {
  return useHash((s) => s.hash);
}

export { navigate } from '../stores/route';

export interface Route {
  tab: Tab;
  arg: string;
  /** Выбранный игрок (ключ) или null, пока нет данных. */
  me: PlayerKey | null;
  /** Код игрока для ссылок (p123/f4) или ''. */
  meCode: string;
  /** Приватная вкладка ждёт загрузки приватного модуля. */
  waiting: boolean;
}

export function useRoute(): Route {
  const hash = useHashRoute();
  const ctx = useData((s) => s.ctx);
  const owner = useData((s) => s.OWNER);
  const savedMe = useS('me');
  const mobile = useIsMobile();
  const priv = useRegistry((s) => s.priv);
  const p = parseHash(hash);
  const { tab, arg } = resolveTab(p, { owner: owner && priv !== 'error', mobile });
  const waiting = isPriv(tab) && priv !== 'ready';
  if (!ctx) return { tab, arg, me: null, meCode: '', waiting };
  const fromHash = p.code ? fromCode(ctx, p.code) : null;
  const me = resolveMe(ctx, fromHash ?? savedMe);
  return { tab, arg, me, meCode: code(ctx.D, me), waiting };
}

/** Побочные эффекты маршрута; вызывать один раз в оболочке. */
export function useRouteEffects(r: Route): void {
  const hash = useHashRoute();
  const ctx = useData((s) => s.ctx);
  const savedMe = useS('me');

  // Игрок из адреса запоминается; при смене — сброс выбранных строк (как в render()) и лимита «Игр» до 40
  // (как при выборе в PlayerPicker), кроме перехода к игре нового игрока: openGameOf уже поставил лимит под неё
  // и ждёт прокрутки (focusGame).
  useLayoutEffect(() => {
    if (!ctx) return;
    const c = parseHash(hash).code;
    const k = c ? fromCode(ctx, c) : null;
    if (k != null && k !== savedMe) {
      const toGame = useUi.getState().focusGame !== null;
      setS({ me: k, pl: null, cp: null, gpl: '', ...(toGame ? {} : { glim: 40 }) });
    }
  }, [hash, ctx, savedMe]);

  // Канонический адрес: #вкладка[.арг]-код (без новой записи в истории).
  useLayoutEffect(() => {
    if (!ctx || !r.meCode) return;
    const canon = buildHash(r.tab, r.arg, r.meCode);
    if (location.hash.slice(1) !== canon) replaceHash(canon);
  }, [ctx, r.tab, r.arg, r.meCode, hash]);

  // Прокрутка наверх при смене вкладки.
  const last = useRef<Tab | null>(null);
  useEffect(() => {
    if (last.current !== null && last.current !== r.tab) window.scrollTo(0, 0);
    last.current = r.tab;
  }, [r.tab]);

  // Смена адреса закрывает мобильное меню (кроме выбора игрока из открытого меню).
  useEffect(() => {
    const on = () => {
      const ui = useUi.getState();
      if (!ui.keepNav) ui.setNav(false);
      useUi.setState({ keepNav: false });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
}
