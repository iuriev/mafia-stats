// Адрес страницы: #<вкладка>[.<аргумент>]-<p123|f45> (как render() в site/index.html; ссылки уже разосланы).
// «Сравнение»: #compare.<B>-<игрок сайта> (слева игрок сайта, старые ссылки) или #compare.<A>.<B>-<игрок сайта>.

export const PUBLIC_TABS = [
  'overview',
  'first-night',
  'rivals',
  'compare',
  'seats',
  'games',
  'viz',
  'videos',
  'analysis',
  'club',
  'evening',
  'settings',
] as const;
/** Вкладки только для владельца («Видео с играми» и «Разбор игры» — публичные). */
export const PRIV = ['year', 'forecast', 'ask', 'nicks'] as const;
export const TABS: readonly string[] = [...PUBLIC_TABS, ...PRIV];
export type Tab = (typeof PUBLIC_TABS)[number] | (typeof PRIV)[number];

/** Заголовки вкладок (русский — ключ перевода). */
export const TITLES: Record<Tab, string> = {
  ask: 'Спросить',
  overview: 'Обзор',
  'first-night': 'Первая ночь',
  rivals: 'Соперники',
  compare: 'Сравнение',
  viz: 'Визуализации',
  club: 'Игроки и рейтинг клуба',
  evening: 'Карточка вечера',
  seats: 'Рассадка',
  games: 'Игры',
  nicks: 'Ники игроков',
  year: 'Как прошёл год',
  forecast: 'Подготовка к игре',
  videos: 'Видео с играми',
  analysis: 'Разбор игры',
  settings: 'Настройки',
};

export const isPriv = (t: string): boolean => (PRIV as readonly string[]).includes(t);
export const isTab = (t: string): t is Tab => TABS.includes(t);

export interface ParsedHash {
  /** Вкладка как в адресе (может быть пустой или неизвестной). */
  tab: string;
  /** Аргумент после точки: id игры, код второго игрока и т. п. */
  arg: string;
  /** Код игрока p<uid>|f<индекс> или ''. */
  code: string;
}

const RX = /^([a-z-]*?)(?:\.([\w.-]+?))?(?:-([pf]\d+))?$/;

/** Разбор хэша (с # или без). Не совпало с шаблоном — всё пустое. */
export function parseHash(hash: string): ParsedHash {
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  const m = h.match(RX);
  return { tab: m?.[1] ?? '', arg: m?.[2] ?? '', code: m?.[3] ?? '' };
}

/** Сборка хэша без #. */
export function buildHash(tab: string, arg: string, code: string): string {
  return tab + (arg ? '.' + arg : '') + (code ? '-' + code : '');
}

export interface RouteEnv {
  owner: boolean;
  mobile: boolean;
}

/** Каноническая вкладка и аргумент: неизвестная → overview, «Настройки» только на мобильном, приватные — только владельцу. */
export function resolveTab(p: ParsedHash, env: RouteEnv): { tab: Tab; arg: string } {
  let tab: Tab = isTab(p.tab) ? p.tab : 'overview';
  if (tab === 'settings' && !env.mobile) tab = 'overview';
  if (isPriv(tab) && !env.owner) tab = 'overview';
  return { tab, arg: tab === p.tab ? p.arg : '' };
}

/** Пункт меню, который подсвечивается для вкладки (разбор игры живёт в «Видео»). */
export const navTab = (tab: Tab): Tab => (tab === 'analysis' ? 'videos' : tab);

/** Вкладка для перехода при смене игрока: разбор → видео, аргумент сохраняется только у сравнения. */
export function tabForPlayerSwitch(p: ParsedHash): { tab: string; arg: string } {
  let tab = p.tab || 'overview';
  if (tab === 'analysis') tab = 'videos';
  return { tab, arg: tab === 'compare' ? p.arg : '' };
}

/** Коды игроков «Сравнения» из аргумента: 'B' (слева — игрок сайта, a = '') или 'A.B'. */
export function cmpCodes(arg: string): { a: string; b: string } {
  const i = arg.indexOf('.');
  return i < 0 ? { a: '', b: arg } : { a: arg.slice(0, i), b: arg.slice(i + 1) };
}

/** Аргумент «Сравнения» для пары кодов: слева игрок сайта — короткий вид 'B' (как старые ссылки), иначе 'A.B'. */
export function cmpArg(a: string, b: string, meCode: string): string {
  return !a || a === meCode ? b : a + '.' + b;
}
