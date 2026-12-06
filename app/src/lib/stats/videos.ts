// Видео с играми и разбор игры: форматы базы (полная dist/videos.json — scripts/build-videos.mjs; лёгкий список и файлы
// игр — scripts/data-version.mjs) и чистые функции
// (перенос vdGame/vdKind/vdStage/vdFin/fmtT/videos()/analysis() из site/private.js).
// Тексты этапов и финалов — ключи перевода: t по умолчанию — без перевода (русский, как в эталоне).
import type { Game, MyGame, PlayerKey, RawData } from '../types';

type T = (k: string) => string;
const id: T = (k) => k;

/** Ролик: [название, дата, встраивание 1|0]. */
export type VideoMeta = [title: string, date: string, embed: 0 | 1];
/** Речь: [слот, начало, конец, вид day|split|last|other, текст, сколько живых без уходящего, почему ушёл]. */
export type Speech = [slot: number, t: number, end: number | string, kind: string, text: string, alive?: number | null, why?: string | null];
/** Разбор игры: сводка, решающий момент, ход игры [время, этап, текст], игроки [слот, оценка 1|0|-1, текст]. */
export interface Analysis {
  sum: string;
  key: [t: number | null, text: string] | null;
  tl: [t: number | null, stage: string, text: string][];
  pl: [slot: number, grade: number, text: string][];
}
/** Игра в полной базе dist/videos.json: [ролик, начало, конец, речи или null, разбор или null, финал 3x3|2x2|1x1|guess|'']. */
export type VideoFull = [vid: string, start: number, end: number, speeches: Speech[] | null, analysis: Analysis | null, fin: string];
/** Полная база (dist/videos.json): нужна «Спросить» (речи всех игр) и как запасной вариант без window.__DATA__. */
export interface VideoDbFull {
  V: Record<string, VideoMeta>;
  G: Record<string, VideoFull>;
}
/** Игра в лёгком списке: речи и разбор — флаги 1|0, сами они — в файле игры /assets/v/<id>-<хэш>.json
 *  ('' — файла нет: ни речей, ни разбора, или список собран из полной базы и подробности уже есть). */
export type VideoEntry = [vid: string, start: number, end: number, speeches: 0 | 1, analysis: 0 | 1, fin: string, file: string];
/** Лёгкий список видео (dist/assets/vlist-<хэш>.json). */
export interface VideoList {
  V: Record<string, VideoMeta>;
  G: Record<string, VideoEntry>;
}
/** Файл игры: [речи или null, разбор или null]. */
export type VideoDetail = [speeches: Speech[] | null, analysis: Analysis | null];

/** Адрес файла игры по id и хэшу из списка. */
export const videoFile = (gid: string, hash: string): string => `/assets/v/${gid}-${hash}.json`;

/** Полная база → список (без файлов) и подробности всех игр — как если бы все файлы игр уже загрузились. */
export function splitFull(db: Partial<VideoDbFull>): { list: VideoList; det: Record<string, VideoDetail> } {
  const list: VideoList = { V: db.V || {}, G: {} };
  const det: Record<string, VideoDetail> = {};
  for (const [gid, [vid, a, b, sp, an, fin]] of Object.entries(db.G || {})) {
    list.G[gid] = [vid, a, b, sp ? 1 : 0, an ? 1 : 0, fin, ''];
    if (sp || an) det[gid] = [sp, an];
  }
  return { list, det };
}

/** Игра из списка и её подробности — в формате полной базы (для «Спросить»). */
export const joinVideo = (e: VideoEntry, d: VideoDetail | undefined): VideoFull => [e[0], e[1], e[2], d?.[0] ?? null, d?.[1] ?? null, e[5]];

/** Время в видео: м:сс или ч:мм:сс. */
export function fmtT(s: number): string {
  s = Math.round(s);
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60,
    p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`;
}

/** Вид речи без этапа (старая разметка). */
export const vdKind = (k: string, t: T = id): string => (k === 'last' ? t('последнее слово') : k === 'other' ? t('на голосовании') : '');

/** Этап речи: «в 0», «при 9 · попил», «при 9 · последнее слово (первый убитый)»; без этапа — только вид речи. */
export function vdStage(sp: Speech, t: T = id): string {
  const [, , , k, , alive, why] = sp;
  if (alive == null) return vdKind(k, t);
  const at = alive === 10 ? t('в 0') : t('при') + ' ' + alive;
  if (k === 'split') return at + ' · ' + t('попил');
  if (k === 'other') return at + ' · ' + t('на голосовании');
  if (k !== 'last') return at;
  const w = why === 'night' ? (alive === 9 ? t('первый убитый') : t('убит ночью')) : why === 'vote' ? t('заголосован') : why === 'other' ? t('удалён') : '';
  return at + ' · ' + t('последнее слово') + (w ? ` (${w})` : '');
}

/** Финал игры: «3 в 3», «в угадайке» или ''. */
export const vdFin = (e: string | null | undefined, t: T = id): string =>
  e === '3x3' ? t('3 в 3') : e === '2x2' ? t('2 в 2') : e === '1x1' ? t('1 в 1') : e === 'guess' ? t('в угадайке') : '';

const pairs = new WeakMap<RawData, Map<string, string>>();
/** Пары дублей (игра imafia ↔ та же игра в архиве fiim), в обе стороны; кэш на D. */
export function dupPairs(D: Pick<RawData, 'G'>): Map<string, string> {
  let m = pairs.get(D as RawData);
  if (!m) {
    m = new Map();
    for (const g of D.G)
      if (g[7]) {
        m.set(g[0], g[7]);
        m.set(g[7], g[0]);
      }
    pairs.set(D as RawData, m);
  }
  return m;
}

/** Видео игры (или её дубля) и id, под которым игра лежит в базе (для ссылки на разбор). */
export function findVideo<T>(db: { G: Record<string, T> }, pair: Map<string, string>, gid: string): { v: T; id: string } | null {
  if (db.G[gid]) return { v: db.G[gid], id: gid };
  const d = pair.get(gid);
  return d != null && db.G[d] ? { v: db.G[d], id: d } : null;
}

export interface PlayerVideo {
  g: MyGame;
  v: VideoEntry;
  /** id игры в базе видео (сама игра или её дубль); по нему грузится файл игры с речами. */
  vid: string;
}

/** Игры игрока с видео, новые сверху (M — выборка по фильтрам). Речи — в файле игры, см. slotSpeeches. */
export function playerVideos(M: MyGame[], db: Pick<VideoList, 'G'>, pair: Map<string, string>): PlayerVideo[] {
  const out: PlayerVideo[] = [];
  for (let i = M.length - 1; i >= 0; i--) {
    const g = M[i]!;
    const f = findVideo(db, pair, g.id);
    if (f) out.push({ g, v: f.v, vid: f.id });
  }
  return out;
}

/** Речи одного слота из файла игры. */
export const slotSpeeches = (d: VideoDetail | undefined, slot: number): Speech[] => (d?.[0] || []).filter((s) => s[0] === slot);

/** Игра для разбора по id из базы (без фильтров, все игры D.G): места с ключами игроков, доп и «убит первым». */
export function analysisGame(D: Pick<RawData, 'G'>, keyFn: (p: number) => PlayerKey, gid: string): Game | null {
  const raw = D.G.find((x) => x[0] === gid);
  if (!raw) return null;
  return {
    id: raw[0],
    src: raw[1],
    kind: raw[2],
    no: raw[3],
    date: raw[4],
    win: raw[5],
    seats: raw[6].map((s) => ({ k: keyFn(s[0]), r: s[1], pts: null, ex: s[3] || 0, fk: s[4], bm: null })),
  };
}

/** Слоты мафии (мафия и дон) через запятую. */
export const mafiaSlots = (g: Pick<Game, 'seats'>): string =>
  g.seats
    .map((s, i) => (s.r >= 3 ? i + 1 : 0))
    .filter(Boolean)
    .join(', ');

/** Секунда, с которой открывать видео (на 3 с раньше речи). */
const from = (t: number) => Math.max(0, t - 3);
/** Ссылка на YouTube с отметкой времени. */
export const ytUrl = (vid: string, t: number): string => `https://youtu.be/${encodeURIComponent(vid)}?t=${from(t)}`;
/** Встроенный плеер без cookies, автозапуск с отметки. */
export const ytEmbed = (vid: string, t: number): string =>
  `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?start=${from(t)}&autoplay=1&playsinline=1&rel=0`;
