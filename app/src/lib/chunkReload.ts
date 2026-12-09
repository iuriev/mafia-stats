// Не скачался чанк раздела (сбой сети или вкладка пережила деплой — старых файлов уже нет): Vite шлёт событие
// vite:preloadError. React.lazy запоминает неудачу, поэтому помогает только перезагрузка страницы — делаем её сами,
// не чаще раза в GAP_MS (метка в sessionStorage), иначе остаётся заглушка ErrorBoundary с кнопкой «Перезагрузить».
// Без сети перезагрузка дала бы страницу браузера «нет подключения» — ждём события online.

export const GAP_MS = 30_000;
const KEY = 'mafChunkReload';

export interface ChunkReloadEnv {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  online: () => boolean;
  reload: () => void;
  onOnline: (cb: () => void) => void;
  now?: () => number;
}

/** Обработчик vite:preloadError; true — перезагрузка запланирована. */
export function createChunkReload(env: ChunkReloadEnv) {
  let pending = false;
  return function onPreloadError(): boolean {
    if (pending) return true;
    const now = env.now?.() ?? Date.now();
    let last = 0;
    try {
      last = Number(env.storage?.getItem(KEY)) || 0;
    } catch {
      /* sessionStorage недоступен */
    }
    if (now - last < GAP_MS) return false; // уже перезагружали только что — не зацикливаемся
    try {
      env.storage?.setItem(KEY, String(now));
    } catch {
      /* без метки: защита от цикла только в пределах страницы */
    }
    pending = true;
    if (env.online()) env.reload();
    else env.onOnline(env.reload);
    return true;
  };
}

export function installChunkReload(w: Window = window) {
  let storage: Storage | null = null;
  try {
    storage = w.sessionStorage;
  } catch {
    /* доступ к sessionStorage запрещён */
  }
  const handler = createChunkReload({
    storage,
    online: () => w.navigator.onLine !== false,
    reload: () => w.location.reload(),
    onOnline: (cb) => w.addEventListener('online', cb, { once: true }),
  });
  w.addEventListener('vite:preloadError', () => void handler());
  return handler;
}
