// Ошибки JS у посетителей → POST /api/err (functions/api/err.js, хранятся в KV 30 дней).
// Подключается в main.tsx только в сборке (не в dev и не в тестах). Одна и та же ошибка уходит один раз за сессию
// вкладки (sessionStorage), не больше LIMIT отправок на страницу. Адрес — без query-параметров (хэш маршрута остаётся).

export interface ErrReport {
  message: string;
  stack: string;
  url: string;
  ver: string;
  ua: string;
  t: string;
  owner: boolean;
}

export interface ReporterEnv {
  send: (body: string) => void;
  /** Хранилище для дедупа в сессии; без него — только в памяти страницы. */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  ver: string;
  owner: () => boolean;
  href: () => string;
  ua: string;
  now?: () => Date;
}

export const LIMIT = 5;
const STACK = 2048;
const MSG = 500;
const SEEN = 'mafErrSeen';

/** Адрес без query: origin + путь + хэш маршрута. */
export function cleanUrl(href: string): string {
  try {
    const u = new URL(href);
    return (u.origin + u.pathname + u.hash).slice(0, 300);
  } catch {
    return '';
  }
}

/** Короткий хэш строки (FNV-1a, 32 бита) — ключ дедупа. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** Шум, который не про наш код: расширения браузера, кросс-доменные «Script error.», ResizeObserver. */
export function isNoise(message: string, stack: string): boolean {
  if (!message) return true;
  if (/^Script error\.?$/.test(message) && !stack) return true;
  if (/ResizeObserver loop/.test(message)) return true;
  return /(?:chrome|moz|safari(?:-web)?)-extension:\/\//.test(stack);
}

function normalize(err: unknown): { message: string; stack: string } {
  if (err instanceof Error) return { message: `${err.name}: ${err.message}`, stack: err.stack ?? '' };
  if (typeof err === 'string') return { message: err, stack: '' };
  try {
    return { message: JSON.stringify(err) ?? String(err), stack: '' };
  } catch {
    return { message: String(err), stack: '' };
  }
}

export function createReporter(env: ReporterEnv) {
  let sent = 0;
  const seen = new Set<string>(readSeen(env.storage));
  return function report(err: unknown, fallbackMessage = ''): boolean {
    if (sent >= LIMIT) return false;
    const n = normalize(err ?? fallbackMessage);
    const message = (n.message || fallbackMessage).slice(0, MSG);
    const stack = n.stack.slice(0, STACK);
    if (isNoise(message, stack)) return false;
    const key = hash(message + '\n' + stack);
    if (seen.has(key)) return false;
    seen.add(key);
    writeSeen(env.storage, seen);
    sent++;
    const body: ErrReport = {
      message,
      stack,
      url: cleanUrl(env.href()),
      ver: env.ver,
      ua: env.ua.slice(0, 300),
      t: (env.now?.() ?? new Date()).toISOString(),
      owner: env.owner(),
    };
    try {
      env.send(JSON.stringify(body));
    } catch {
      /* отправка не должна ронять страницу */
    }
    return true;
  };
}

function readSeen(s: ReporterEnv['storage']): string[] {
  try {
    const v: unknown = JSON.parse(s?.getItem(SEEN) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeSeen(s: ReporterEnv['storage'], seen: Set<string>) {
  try {
    s?.setItem(SEEN, JSON.stringify([...seen].slice(-50)));
  } catch {
    /* приватный режим / переполнение — дедуп только в памяти */
  }
}

/** Отправка: sendBeacon (переживает уход со страницы), запасной путь — fetch keepalive. */
export function beacon(body: string, nav: Navigator = navigator, f: typeof fetch = fetch) {
  if (typeof nav.sendBeacon === 'function' && nav.sendBeacon('/api/err', body)) return;
  void f('/api/err', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
}

let current: ((err: unknown, fallbackMessage?: string) => boolean) | null = null;

/** Сообщить об ошибке (из error boundary). Без установки — ничего не делает. */
export const reportError = (err: unknown) => void current?.(err);

/** Глобальные обработчики error и unhandledrejection; версия сборки — имя главного чанка. */
export function installErrorReporting(w: Window = window, ver = verFromUrl(import.meta.url)) {
  let storage: Storage | null = null;
  try {
    storage = w.sessionStorage;
  } catch {
    /* доступ к sessionStorage запрещён */
  }
  const report = createReporter({
    send: (b) => beacon(b, w.navigator),
    storage,
    ver,
    owner: () => !!(w as unknown as { __OWNER__?: boolean }).__OWNER__,
    href: () => w.location.href,
    ua: w.navigator.userAgent,
  });
  current = report;
  w.addEventListener('error', (e) => void report(e.error, e.message));
  w.addEventListener('unhandledrejection', (e) => void report(e.reason, 'unhandledrejection'));
  return report;
}

/** «/assets/index-AbC123.js» → «index-AbC123». */
export function verFromUrl(url: string): string {
  return (url.split(/[?#]/)[0]?.split('/').pop() ?? '').replace(/\.[jt]sx?$/, '').slice(0, 80);
}
