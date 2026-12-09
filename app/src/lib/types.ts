// Типы данных сайта: сырой формат dist/data.json (см. scripts/build-data.mjs) и развёрнутые игры,
// как их строил старый data() в site/index.html.

/** Роль: 1 мирный, 2 шериф, 3 мафия, 4 дон. */
export type Role = 1 | 2 | 3 | 4;
/** Итог игры: 1 победа города, 2 победа мафии, 0 ничья. */
export type Win = 0 | 1 | 2;
/** Источник: imafia или архив fiim. */
export type Src = 'i' | 'f';

/** Место в сырой игре: [uid или -(индекс в FN+1), роль, баллы, доп, убит первым, лучший ход]. */
export type RawSeat = [p: number, r: Role, pts: number | null, ex: number, fk: number, bm: number | null];
/** Сырая игра: [id, источник, вид, номер, дата, итог, места, id дубля или 0]. */
export type RawGame = [id: string, src: Src, kind: string, no: string, date: string, win: Win, seats: RawSeat[], dup: string | 0];

/** Способ связи ника fiim с uid imafia. */
export type NickMethod = 'exact' | 'nick' | 'likely' | 'manual' | 'none' | (string & {});
/** Правки ников: ник fiim → uid imafia или null (отвязать). */
export type NickOverrides = Record<string, number | null>;

export interface RawData {
  /** uid → ник imafia. */
  PL: Record<string, string>;
  /** Ники fiim (индекс используется в местах как -(i+1) и в кодах игроков f<i>). */
  FN: string[];
  /** Автоматическая связь ник fiim → [uid, способ]. */
  FM: Record<string, [number | null, NickMethod]>;
  /** Ник fiim → [игр, первая дата, последняя дата]. */
  FS: Record<string, [number, string, string]>;
  G: RawGame[];
  /** uid владельца (игрок по умолчанию). */
  ME: number;
  /** Правки ников, зашитые в сборку. */
  OV?: NickOverrides;
  /** Дата обновления данных, YYYY-MM-DD. */
  updated: string;
}

/** Ключ игрока: uid imafia или `f:<ник fiim>` для ника без связи. */
export type PlayerKey = number | `f:${string}`;

export interface Seat {
  k: PlayerKey;
  r: Role;
  pts: number | null;
  ex: number;
  fk: number;
  bm: number | null;
}

export interface Game {
  id: string;
  src: Src;
  kind: string;
  no: string;
  date: string;
  win: Win;
  seats: Seat[];
}

/** Игра выбранного игрока: его слот (mi), роль, победа, доп, убит первым, лучший ход. */
export interface MyGame extends Game {
  mi: number;
  role: Role;
  won: boolean;
  ex: number;
  fk: number;
  bm: number | null;
}

/** Выборка: A — все игры клуба по фильтру, M — игры выбранного игрока. */
export interface Selection {
  A: Game[];
  M: MyGame[];
}

export type SrcFilter = 'all' | Src;
/** Период: all, год (YYYY), d90, d365. */
export type Period = string;

/** Объект настроек S (localStorage mafS2). Поля — как в старом site/index.html. */
export interface Settings {
  src: SrcFilter;
  per: Period;
  pl: PlayerKey | null;
  sort: string;
  dir: number;
  fn: string;
  gr: string;
  gres: string;
  gpl: string;
  gall: boolean;
  gsrc: string;
  glim: number;
  cmin: number;
  rmin: number;
  rsort: string;
  cs: string;
  cd: number;
  cp: PlayerKey | null;
  nq: string;
  nf: string;
  ne: string | null;
  evAll: boolean;
  me: PlayerKey | null;
  grel: string;
  vz: string;
  vr: number;
  vm: string;
  vw: number;
  vf: string;
  vcmp: string;
  vn: string;
  vmin: number;
  vsel: string | null;
  fq: string;
  fgn: number;
  fpick: Record<string, string>;
  fall: boolean;
  /** Шапка свёрнута (только заголовок и подзаголовок, без фильтров; на компьютере). */
  tbc?: boolean;
  /** Сортировка таблицы ников (появляется не у всех). */
  nsk?: string;
  nsd?: number;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  src: 'all',
  per: 'all',
  pl: null,
  sort: 'n',
  dir: -1,
  fn: 'don',
  gr: '0',
  gres: '',
  gpl: '',
  gall: false,
  gsrc: '',
  glim: 40,
  cmin: 10,
  rmin: 5,
  rsort: 'n',
  cs: 'n',
  cd: -1,
  cp: null,
  nq: '',
  nf: 'check',
  ne: null,
  evAll: false,
  me: null,
  grel: 'any',
  vz: 'net',
  vr: 0,
  vm: 'win',
  vw: 20,
  vf: 'role',
  vcmp: '',
  vn: 'scatter',
  vmin: 20,
  vsel: null,
  fq: '',
  fgn: 4,
  fpick: {},
  fall: false,
} satisfies Settings);

/** Контекст ников: данные + правки + версия правок. Новый объект на каждую версию — по нему кэшируются расчёты. */
export interface NickCtx {
  D: RawData;
  OV: NickOverrides;
  v: number;
}
