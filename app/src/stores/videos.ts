// База видео с играми (публичная). Грузится по требованию и по частям:
//  • лёгкий список (window.__DATA__.vlist — /assets/vlist-<хэш>.json): ролики, игры, флаги речей и разбора, хэш файла игры —
//    его хватает «Видео с играми» на список и счётчики и «Разбору игры» на заголовок;
//  • файл игры (/assets/v/<id>-<хэш>.json: речи и разбор) — loadGame, когда карточка игры близко к экрану или открыт разбор;
//  • полная база (window.__DATA__.videos, запасной адрес /videos.json — см. fetchVersioned) — loadAllVideos для «Спросить»
//    (речи всех игр идут в ответ Claude) и запасной путь: без __DATA__ (vite dev, тесты), если список или файл игры
//    не загрузился (вкладка, открытая до деплоя, спрашивает уже удалённую версию).
import { create } from 'zustand';
import {
  dupPairs,
  findVideo,
  joinVideo,
  splitFull,
  videoFile,
  type VideoDbFull,
  type VideoDetail,
  type VideoEntry,
  type VideoFull,
  type VideoList,
  type VideoMeta,
} from '../lib/stats/videos';
import { fetchVersioned, useData } from './data';

type Status = 'idle' | 'loading' | 'ok' | 'err';
/** Файл игры: загружен, грузится или не загрузился (повторный loadGame пробует снова). */
export type GameDet = VideoDetail | 'loading' | 'err';

interface VideoStore {
  st: Status;
  V: Record<string, VideoMeta>;
  G: Record<string, VideoEntry>;
  /** Файлы игр по id игры в базе. */
  det: Record<string, GameDet>;
  /** Загружена полная база: подробности есть у всех игр. */
  full: boolean;
}

const EMPTY = (): VideoStore => ({ st: 'idle', V: {}, G: {}, det: {}, full: false });
export const useVideos = create<VideoStore>()(EMPTY);

let pending: Promise<void> | null = null;
let fullPending: Promise<boolean> | null = null;
const gamePending = new Map<string, Promise<void>>();

const getJson = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.json()) as T;
};

/** Полная база: список и все подробности. true — загрузилась. */
function loadFull(): Promise<boolean> {
  if (useVideos.getState().full) return Promise.resolve(true);
  fullPending ??= fetchVersioned('videos', '/videos.json')
    .then((r) => r.json() as Promise<Partial<VideoDbFull>>)
    .then((j) => {
      const { list, det } = splitFull(j);
      useVideos.setState({ V: list.V, G: list.G, det, full: true, st: 'ok' });
      return true;
    })
    .catch(() => false)
    .finally(() => {
      fullPending = null;
    });
  return fullPending;
}

/** Загрузить список (повторный вызов возвращает ту же загрузку). Ошибку не бросает — смотри st === 'err'. */
export function loadVideos(): Promise<void> {
  const { st } = useVideos.getState();
  if (st === 'ok' || st === 'err') return Promise.resolve();
  if (pending) return pending;
  useVideos.setState({ st: 'loading' });
  const url = typeof window !== 'undefined' ? window.__DATA__?.vlist : undefined;
  pending = (async () => {
    if (url) {
      try {
        const j = await getJson<Partial<VideoList>>(url);
        useVideos.setState({ V: j.V || {}, G: j.G || {}, st: 'ok' });
        return;
      } catch {
        /* запасной путь — полная база */
      }
    }
    if (!(await loadFull())) useVideos.setState({ st: 'err' });
  })().finally(() => {
    pending = null;
  });
  return pending;
}

/** Полная база для «Спросить» (речи всех игр). Ошибку не бросает: без неё videoOf отдаёт игры без речей. */
export async function loadAllVideos(): Promise<void> {
  await loadVideos();
  await loadFull();
}

/** Загрузить файл игры (речи и разбор). Нет файла или уже загружен — ничего не делает; ошибка — det[gid] = 'err'. */
export function loadGame(gid: string): Promise<void> {
  const s = useVideos.getState();
  const e = s.G[gid];
  const d = s.det[gid];
  if (!e || !e[6] || (d && d !== 'err')) return gamePending.get(gid) ?? Promise.resolve();
  const setDet = (v: GameDet) => useVideos.setState((x) => ({ det: { ...x.det, [gid]: v } }));
  setDet('loading');
  const p = getJson<VideoDetail>(videoFile(gid, e[6]))
    .then((j) => {
      if (!Array.isArray(j)) throw new Error('bad file');
      setDet(j);
    })
    .catch(async () => {
      // файла этой версии уже нет (вкладка открыта до деплоя) — берём полную базу, в ней есть все игры
      if (!(await loadFull()) || !useVideos.getState().det[gid] || useVideos.getState().det[gid] === 'loading') setDet('err');
    })
    .finally(() => gamePending.delete(gid));
  gamePending.set(gid, p);
  return p;
}

/** Видео игры или её дубля (imafia ↔ fiim) с речами и разбором, если файл игры загружен; null — нет видео или база
 *  ещё не загружена. */
export function videoOf(gid: string): VideoFull | null {
  const db = useVideos.getState();
  const D = useData.getState().D;
  if (db.st !== 'ok') return null;
  const f = D ? findVideo(db, dupPairs(D), gid) : db.G[gid] ? { v: db.G[gid], id: gid } : null;
  if (!f) return null;
  const d = db.det[f.id];
  return joinVideo(f.v, typeof d === 'object' ? d : undefined);
}

/** Для тестов: сбросить базу. */
export function resetVideos(): void {
  pending = null;
  fullPending = null;
  gamePending.clear();
  useVideos.setState(EMPTY(), true);
}
