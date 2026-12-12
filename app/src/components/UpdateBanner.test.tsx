import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_EVERY, UpdateBanner, whatIsNew } from './UpdateBanner';

const CUR = { data: '/assets/data-aaaaaaaaaa.json', videos: '/assets/videos-bbbbbbbbbb.json', vlist: '/assets/vlist-cccccccccc.json' };

describe('whatIsNew', () => {
  it('новые данные — игры, новый только список видео — видео, те же — ничего', () => {
    expect(whatIsNew(CUR, { ...CUR, data: '/assets/data-dddddddddd.json' })).toBe('games');
    expect(whatIsNew(CUR, { ...CUR, vlist: '/assets/vlist-dddddddddd.json' })).toBe('videos');
    expect(whatIsNew(CUR, { ...CUR })).toBeNull();
  });
  it('нет своих версий (vite dev) или ответа сервера — ничего', () => {
    expect(whatIsNew(undefined, CUR)).toBeNull();
    expect(whatIsNew(CUR, null)).toBeNull();
  });
});

describe('UpdateBanner', () => {
  let served: typeof CUR;
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(served)));
  const show = () => document.dispatchEvent(new Event('visibilitychange'));

  beforeEach(() => {
    served = { ...CUR };
    window.__DATA__ = { ...CUR };
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    delete window.__DATA__;
    fetchMock.mockClear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('данные те же — плашки нет', async () => {
    render(<UpdateBanner />);
    await act(async () => show());
    expect(fetchMock).toHaveBeenCalledWith('/version.json', { cache: 'no-cache' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('вернулись на вкладку, а на сайте новые игры — плашка, «Обновить» перезагружает страницу', async () => {
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload });
    served = { ...CUR, data: '/assets/data-dddddddddd.json' };
    render(<UpdateBanner />);
    await act(async () => show());
    expect(await screen.findByRole('status')).toHaveTextContent('Есть новые игры');
    await userEvent.click(screen.getByRole('button', { name: 'Обновить' }));
    expect(reload).toHaveBeenCalled();
  });

  it('вкладка открыта на экране — проверка раз в 5 минут находит новые видео', async () => {
    render(<UpdateBanner />);
    served = { ...CUR, vlist: '/assets/vlist-dddddddddd.json' };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHECK_EVERY);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Есть новые видео');
  });

  it('без window.__DATA__ (vite dev) сервер не спрашивает', async () => {
    delete window.__DATA__;
    render(<UpdateBanner />);
    await act(async () => show());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
