// Синтетическая база видео для тестов «Видео с играми» и «Разбора игры» (по играм фикстуры data.json).
import { vi } from 'vitest';
import { splitFull, videoFile, type Analysis, type Speech, type VideoDbFull } from '../lib/stats/videos';
import type { RawData } from '../lib/types';
import { FIXTURE } from './golden';
import { readFileSync } from 'node:fs';

/** Игра с речами и разбором; её ролик встраивается. */
export const AN_GAME = 'club-190';
/** Ролик, который нельзя встраивать (embed=0), — у игры club-189. */
export const NOEMBED_GAME = 'club-189';

/** Все игры 5686 на imafia получают видео (их больше 30 — для «Показать ещё»); club-190 — с речами и разбором. */
export function videoDb(D: RawData): VideoDbFull {
  const db: VideoDbFull = { V: { vidA: ['Игры 02.12.2026', '2026-12-02', 1], vidB: ['Без встраивания', '2026-12-02', 0] }, G: {} };
  for (const g of D.G) if (g[1] === 'i' && g[6].some((s) => s[0] === 5686)) db.G[g[0]] = ['vidA', 100, 200, null, null, ''];
  const sp: Speech[] = [
    [2, 1234, 1290, 'day', 'Речь KHARKIV в первый день.', 10, ''],
    [2, 2400, 2450, 'last', 'Последнее слово KHARKIV.', 7, 'vote'],
    [5, 1300, 1350, 'day', 'Речь пятого слота.', 10, ''],
  ];
  const an: Analysis = {
    sum: 'Сводка разбора игры.',
    key: [2000, 'Решающий момент игры.'],
    tl: [
      [1000, 'День 1', 'Первый круг.'],
      [null, 'Ночь 1', 'Ночью убит 5.'],
    ],
    pl: [
      [1, 1, 'Шериф помог городу.'],
      [2, -1, 'KHARKIV ошибся.'],
      [8, 0, 'Дон без заметного влияния.'],
    ],
  };
  db.G[AN_GAME] = ['vidA', 900, 5000, sp, an, '3x3'];
  db.G[NOEMBED_GAME] = ['vidB', 50, 3000, [], null, ''];
  return db;
}

/** Адрес лёгкого списка в тестах с window.__DATA__.vlist (split). */
export const VLIST = '/assets/vlist-test000000.json';
/** Адрес полной базы с хэшем в тестах split. */
export const VFULL = '/assets/videos-test000000.json';
const HASH = 'test000000';

/** fetch: data.json — фикстура, /videos.json — синтетическая база (или ошибка), остальное — 404.
 *  split: ещё и window.__DATA__ как после сборки — лёгкий список VLIST и файлы игр /assets/v/<id>-<хэш>.json
 *  (failList — список не отдаётся, failGames — эти файлы игр отдают 404). Сбросить — unstubVideos(). */
export function stubFetchVideos(D: RawData, { fail = false, split = false, failList = false, failGames = [] as string[] } = {}) {
  const body = readFileSync(FIXTURE);
  const db = videoDb(D);
  const { list, det } = splitFull(db);
  for (const [gid, e] of Object.entries(list.G)) if (det[gid]) e[6] = HASH;
  if (split) window.__DATA__ = { data: '/data.json', videos: VFULL, vlist: VLIST };
  const f = vi.fn(async (url: string | URL) => {
    const u = String(url);
    if (split && u === VLIST) return failList ? new Response('no', { status: 404 }) : Response.json(list);
    const gid = Object.keys(det).find((g) => u === videoFile(g, HASH));
    if (split && gid) return failGames.includes(gid) ? new Response('no', { status: 404 }) : Response.json(det[gid]);
    if (u.endsWith('videos.json') || u === VFULL) return fail ? new Response('no', { status: 500 }) : Response.json(db);
    if (u.endsWith('data.json')) return new Response(new Uint8Array(body), { headers: { 'content-length': String(body.length) } });
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', f);
  return f;
}

/** Убрать window.__DATA__, который ставит stubFetchVideos({ split: true }). */
export function unstubVideos(): void {
  delete window.__DATA__;
}
