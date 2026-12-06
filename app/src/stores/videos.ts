// База видео с играми (публичная: копия с хэшем из window.__DATA__, запасной адрес /videos.json — см. fetchVersioned):
// загружается один раз по требованию — для «Видео с играми», «Разбора игры» и «Спросить» (там речи идут в ответ Claude).
// Перенос VD/vdLoad/vdGame из site/private.js.
import { create } from 'zustand';
import { dupPairs, findVideo, type VideoDb, type VideoGame } from '../lib/stats/videos';
import { fetchVersioned, useData } from './data';

type Status = 'idle' | 'loading' | 'ok' | 'err';

interface VideoStore extends VideoDb {
  st: Status;
}

export const useVideos = create<VideoStore>()(() => ({ st: 'idle', V: {}, G: {} }));

let pending: Promise<void> | null = null;

/** Загрузить базу (повторный вызов возвращает ту же загрузку). Ошибку не бросает — смотри st === 'err'. */
export function loadVideos(): Promise<void> {
  const { st } = useVideos.getState();
  if (st === 'ok' || st === 'err') return Promise.resolve();
  if (pending) return pending;
  useVideos.setState({ st: 'loading' });
  pending = fetchVersioned('videos', '/videos.json')
    .then((r) => r.json() as Promise<Partial<VideoDb>>)
    .then((j) => useVideos.setState({ V: j.V || {}, G: j.G || {}, st: 'ok' }))
    .catch(() => useVideos.setState({ st: 'err' }))
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** Видео игры или её дубля (imafia ↔ fiim); null — нет видео или база ещё не загружена. */
export function videoOf(gid: string): VideoGame | null {
  const db = useVideos.getState();
  const D = useData.getState().D;
  if (db.st !== 'ok') return null;
  return D ? (findVideo(db, dupPairs(D), gid)?.v ?? null) : (db.G[gid] ?? null);
}

/** Для тестов: сбросить базу. */
export function resetVideos(): void {
  pending = null;
  useVideos.setState({ st: 'idle', V: {}, G: {} }, true);
}
