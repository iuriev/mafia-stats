import { describe, expect, it, vi } from 'vitest';
import { createChunkReload, GAP_MS, installChunkReload } from './chunkReload';

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

function env(over: Partial<Parameters<typeof createChunkReload>[0]> = {}) {
  return {
    storage: memStorage(),
    online: () => true,
    reload: vi.fn(),
    onOnline: vi.fn(),
    now: () => 1_000_000,
    ...over,
  };
}

describe('chunkReload', () => {
  it('перезагружает страницу при первой ошибке', () => {
    const e = env();
    expect(createChunkReload(e)()).toBe(true);
    expect(e.reload).toHaveBeenCalledOnce();
  });

  it('не перезагружает второй раз подряд в пределах GAP_MS (после перезагрузки)', () => {
    const storage = memStorage();
    const first = env({ storage });
    createChunkReload(first)();
    const again = env({ storage, now: () => 1_000_000 + GAP_MS - 1 });
    expect(createChunkReload(again)()).toBe(false);
    expect(again.reload).not.toHaveBeenCalled();
    const later = env({ storage, now: () => 1_000_000 + GAP_MS });
    expect(createChunkReload(later)()).toBe(true);
    expect(later.reload).toHaveBeenCalledOnce();
  });

  it('несколько ошибок на одной странице — одна перезагрузка', () => {
    const e = env();
    const h = createChunkReload(e);
    h();
    expect(h()).toBe(true);
    expect(e.reload).toHaveBeenCalledOnce();
  });

  it('без сети ждёт online', () => {
    const e = env({ online: () => false });
    createChunkReload(e)();
    expect(e.reload).not.toHaveBeenCalled();
    expect(e.onOnline).toHaveBeenCalledWith(e.reload);
  });

  it('работает без sessionStorage и при ошибках хранилища', () => {
    const e = env({ storage: null });
    expect(createChunkReload(e)()).toBe(true);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const b = env({ storage: broken });
    expect(createChunkReload(b)()).toBe(true);
    expect(b.reload).toHaveBeenCalledOnce();
  });

  it('installChunkReload слушает vite:preloadError', () => {
    const reload = vi.fn();
    const listeners: Record<string, (() => void)[]> = {};
    const w = {
      sessionStorage: memStorage(),
      navigator: { onLine: true },
      location: { reload },
      addEventListener: (t: string, cb: () => void) => {
        listeners[t] = [...(listeners[t] ?? []), cb];
      },
    } as unknown as Window;
    installChunkReload(w);
    for (const cb of listeners['vite:preloadError'] ?? []) cb();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('installChunkReload: без сети подписывается на online, sessionStorage может бросать', () => {
    const reload = vi.fn();
    const listeners: Record<string, (() => void)[]> = {};
    const w = {
      get sessionStorage(): Storage {
        throw new Error('denied');
      },
      navigator: { onLine: false },
      location: { reload },
      addEventListener: (t: string, cb: () => void) => {
        listeners[t] = [...(listeners[t] ?? []), cb];
      },
    } as unknown as Window;
    installChunkReload(w);
    for (const cb of listeners['vite:preloadError'] ?? []) cb();
    expect(reload).not.toHaveBeenCalled();
    for (const cb of listeners.online ?? []) cb();
    expect(reload).toHaveBeenCalledOnce();
  });
});
