import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useHashRoute } from '../hooks/useRoute';
import { navigate, replaceHash, useHash } from './route';

const fire = (type: string) => act(() => void window.dispatchEvent(new Event(type)));

describe('стор адреса', () => {
  it('hashchange и popstate обновляют хэш; useHashRoute — обёртка', () => {
    history.replaceState(null, '', '/#seats-p5686');
    const { result } = renderHook(() => useHashRoute());
    expect(result.current).toBe('seats-p5686');
    // Смена адреса без событий не видна, пока не придёт hashchange/popstate.
    window.location.hash = 'games-p5686';
    fire('hashchange');
    expect(result.current).toBe('games-p5686');
    window.location.hash = 'club-p5686';
    fire('popstate');
    expect(result.current).toBe('club-p5686');
  });

  it('navigate меняет location.hash', async () => {
    history.replaceState(null, '', '/#overview-p5686');
    navigate('rivals-p5686');
    expect(location.hash).toBe('#rivals-p5686');
    fire('hashchange');
    expect(useHash.getState().hash).toBe('rivals-p5686');
  });

  it('replaceHash: без новой записи в истории, стор обновлён сразу', () => {
    history.replaceState(null, '', '/#overview');
    const len = history.length;
    act(() => replaceHash('overview-p5686'));
    expect(location.hash).toBe('#overview-p5686');
    expect(history.length).toBe(len);
    expect(useHash.getState().hash).toBe('overview-p5686');
  });
});
