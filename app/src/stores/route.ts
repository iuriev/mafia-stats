// Адрес страницы (location.hash без #) как zustand-стор: обновляется по hashchange/popstate
// и после replaceHash() (history.replaceState событий не шлёт). Маршрут поверх него — hooks/useRoute.ts.
import { create } from 'zustand';

/** Ссылка вечера для Telegram /e/<дата>[-<стол>][/uk] (og-картинку отдаёт Worker) → хэш раздела «Карточка вечера». */
export function evPathHash(path: string): string | null {
  const m = path.match(/^\/e\/(\d{4}-\d{2}-\d{2}(?:-\d)?)(?:\/(?:uk|ru))?\/?$/);
  return m ? 'evening.' + m[1] : null;
}
if (typeof location !== 'undefined' && !location.hash) {
  const h = evPathHash(location.pathname);
  if (h) history.replaceState(null, '', '/#' + h);
}

const read = () => (typeof location === 'undefined' ? '' : location.hash.slice(1));

interface HashStore {
  /** Текущий хэш без #. */
  hash: string;
  /** Перечитать location.hash (после смены адреса в обход событий). */
  sync: () => void;
}

export const useHash = create<HashStore>()((set) => ({
  hash: read(),
  sync: () => set({ hash: read() }),
}));

if (typeof window !== 'undefined') {
  const on = () => useHash.getState().sync();
  window.addEventListener('hashchange', on);
  window.addEventListener('popstate', on);
}

/** Перейти: меняет location.hash (новая запись в истории; стор обновит hashchange). */
export function navigate(hash: string): void {
  location.hash = hash;
}

/** Заменить хэш без новой записи в истории (канонический адрес) и обновить стор. */
export function replaceHash(hash: string): void {
  try {
    history.replaceState(null, '', '#' + hash);
  } catch {
    /* file:// и т. п. */
  }
  useHash.getState().sync();
}
