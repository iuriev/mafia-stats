// Реестр разделов: вкладка → компонент (lazy). Публичные регистрируются здесь; приватные регистрирует
// приватный модуль (src/private) через registerViews() после import() — только у владельца.
// Ничего из src/private статически не импортировать: иначе приватный код попадёт в публичный бандл.
import { lazy, type ComponentType } from 'react';
import { create } from 'zustand';
import type { Tab } from '../lib/route';

/** Пропсы раздела: аргумент из адреса (#tab.<arg>-p123). */
export interface ViewProps {
  arg: string;
}
export type View = ComponentType<ViewProps>;

/** Перенесённые разделы: app/src/views/<вкладка>/View.tsx подхватывается сам (папка = имя вкладки). */
const FOUND = Object.fromEntries(
  Object.entries(import.meta.glob<{ default: View }>('./*/View.tsx')).map(([p, load]) => [p.split('/')[1], lazy(load)]),
) as Partial<Record<Tab, View>>;

/** Публичные разделы: из своих папок и «Настройки» (только мобильная версия). */
const PUBLIC: Partial<Record<Tab, View>> = {
  settings: lazy(() => import('./Settings')),
  ...FOUND,
};

type PrivState = 'none' | 'loading' | 'ready' | 'error';

interface Registry {
  views: Partial<Record<Tab, View>>;
  /** Состояние загрузки приватного модуля. */
  priv: PrivState;
}

export const useRegistry = create<Registry>()(() => ({ views: { ...PUBLIC }, priv: 'none' }));

/** Зарегистрировать разделы (зовёт приватный модуль). */
export function registerViews(v: Partial<Record<Tab, View>>): void {
  useRegistry.setState((st) => ({ views: { ...st.views, ...v } }));
}

/** Функции приватной части, которые зовёт оболочка (аналог typeof saveOV==='function'). Подписки на смену
 *  игрока или адреса сюда не класть: приватный код подписывается на сторы (useSettings, hashchange) сам. */
export const privateHooks: {
  /** Записать правки ников на сервер (если сервер пуст, а локально они есть). */
  saveOV?: () => Promise<void>;
} = {};

/** Подключить приватный модуль (только владельцу). Повторный вызов ничего не делает. */
export function loadPrivate(): Promise<void> {
  if (useRegistry.getState().priv !== 'none') return Promise.resolve();
  useRegistry.setState({ priv: 'loading' });
  return import('../private/index')
    .then((m) => {
      m.initPrivate();
      useRegistry.setState({ priv: 'ready' });
    })
    .catch(() => useRegistry.setState({ priv: 'error' }));
}
