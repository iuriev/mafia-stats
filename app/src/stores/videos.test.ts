// База видео по частям: лёгкий список, файлы игр, полная база для «Спросить» и как запасной путь.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixture, hasGolden } from '../test/golden';
import { AN_GAME, NOEMBED_GAME, stubFetchVideos, unstubVideos, videoDb, VFULL, VLIST } from '../test/videos';
import { boot, useData } from './data';
import { resetApp } from '../test/app';
import { loadAllVideos, loadGame, loadVideos, resetVideos, useVideos, videoOf } from './videos';

const urls = (f: ReturnType<typeof stubFetchVideos>) => f.mock.calls.map(([u]) => String(u));

describe.skipIf(!hasGolden('videos'))('stores/videos', () => {
  beforeEach(async () => {
    await resetApp();
    resetVideos();
  });
  afterEach(() => {
    unstubVideos();
    vi.unstubAllGlobals();
  });

  it('с window.__DATA__.vlist: список без речей, файл игры — по запросу, повторный loadGame не качает заново', async () => {
    const f = stubFetchVideos(fixture(), { split: true });
    expect(videoOf(AN_GAME)).toBeNull(); // база ещё не загружена
    await Promise.all([loadVideos(), loadVideos()]);
    expect(urls(f)).toEqual([VLIST]);
    const s = useVideos.getState();
    expect(s.st).toBe('ok');
    expect(s.G[AN_GAME]!.slice(0, 6)).toEqual(['vidA', 900, 5000, 1, 1, '3x3']);
    expect(s.det).toEqual({});
    await Promise.all([loadGame(AN_GAME), loadGame(AN_GAME)]);
    await loadGame(AN_GAME);
    await loadGame('club-188'); // без речей и разбора — файла нет
    await loadGame('nope');
    expect(urls(f).filter((u) => u.startsWith('/assets/v/'))).toEqual([`/assets/v/${AN_GAME}-test000000.json`]);
    expect(videoOf(AN_GAME)).toEqual(videoDb(fixture()).G[AN_GAME]);
    expect(videoOf('club-188')).toEqual(['vidA', 100, 200, null, null, '']);
    expect(urls(f).some((u) => u.includes('videos'))).toBe(false);
  });

  it('файла игры нет (вкладка до деплоя) — берёт полную базу', async () => {
    const f = stubFetchVideos(fixture(), { split: true, failGames: [AN_GAME] });
    await loadVideos();
    await loadGame(AN_GAME);
    expect(urls(f)).toContain(VFULL);
    expect(useVideos.getState().full).toBe(true);
    expect(videoOf(AN_GAME)![4]!.sum).toBe('Сводка разбора игры.');
    // полная база уже есть — другие игры без запросов
    const n = f.mock.calls.length;
    await loadGame(NOEMBED_GAME);
    expect(f.mock.calls.length).toBe(n);
  });

  it('файл игры и полная база не загрузились — det = err, повторный loadGame пробует снова', async () => {
    stubFetchVideos(fixture(), { split: true, failGames: [AN_GAME], fail: true });
    await loadVideos();
    await loadGame(AN_GAME);
    expect(useVideos.getState().det[AN_GAME]).toBe('err');
    stubFetchVideos(fixture(), { split: true });
    await loadGame(AN_GAME);
    expect(useVideos.getState().det[AN_GAME]).toEqual(videoDb(fixture()).G[AN_GAME]!.slice(3, 5));
  });

  it('файл игры — не массив (не тот ответ) — тоже запасной путь', async () => {
    const f = stubFetchVideos(fixture(), { split: true });
    await loadVideos();
    f.mockImplementationOnce(async () => Response.json({}));
    await loadGame(AN_GAME);
    expect(useVideos.getState().full).toBe(true);
    expect(typeof useVideos.getState().det[AN_GAME]).toBe('object');
  });

  it('список не загрузился — полная база; и она не загрузилась — st = err', async () => {
    let f = stubFetchVideos(fixture(), { split: true, failList: true });
    await loadVideos();
    expect(urls(f)).toEqual([VLIST, VFULL]);
    expect(useVideos.getState()).toMatchObject({ st: 'ok', full: true });
    resetVideos();
    f = stubFetchVideos(fixture(), { split: true, failList: true, fail: true });
    await loadVideos();
    expect(useVideos.getState().st).toBe('err');
    await loadVideos(); // ошибка не перезапрашивается
    expect(urls(f)).toEqual([VLIST, VFULL, '/videos.json']);
  });

  it('loadAllVideos («Спросить»): список, затем полная база; videoOf находит игру и по дублю', async () => {
    const f = stubFetchVideos(fixture(), { split: true });
    await boot();
    await loadAllVideos();
    expect(urls(f).filter((u) => /videos|vlist/.test(u))).toEqual([VLIST, VFULL]);
    expect(videoOf(AN_GAME)![3]).toHaveLength(3);
    const D = useData.getState().D!;
    const dup = D.G.find((g) => g[7] && useVideos.getState().G[g[7]]);
    if (dup) expect(videoOf(dup[0])).toEqual(videoOf(dup[7] as string));
    await loadAllVideos(); // уже есть — без запросов
    expect(urls(f).filter((u) => /videos|vlist/.test(u))).toHaveLength(2);
  });
});
