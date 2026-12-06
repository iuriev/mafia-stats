import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LIMIT,
  beacon,
  cleanUrl,
  createReporter,
  hash,
  installErrorReporting,
  isNoise,
  reportError,
  verFromUrl,
  type ErrReport,
  type ReporterEnv,
} from './errlog';

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

function setup(over: Partial<ReporterEnv> = {}) {
  const bodies: ErrReport[] = [];
  const storage = memStorage();
  const report = createReporter({
    send: (b) => bodies.push(JSON.parse(b) as ErrReport),
    storage,
    ver: 'index-abc',
    owner: () => false,
    href: () => 'https://x.dev/?token=secret&u=1#players-p5686',
    ua: 'UA/1',
    now: () => new Date('2026-12-06T10:00:00Z'),
    ...over,
  });
  return { report, bodies, storage };
}

describe('errlog', () => {
  it('формат отчёта: сообщение, стек, адрес без query, версия, время, владелец', () => {
    const { report, bodies } = setup({ owner: () => true });
    const e = new TypeError('boom');
    e.stack = 'TypeError: boom\n    at f (https://x.dev/assets/index-abc.js:1:2)';
    expect(report(e)).toBe(true);
    expect(bodies).toEqual([
      {
        message: 'TypeError: boom',
        stack: e.stack,
        url: 'https://x.dev/#players-p5686',
        ver: 'index-abc',
        ua: 'UA/1',
        t: '2026-12-06T10:00:00.000Z',
        owner: true,
      },
    ]);
  });

  it('стек обрезается до 2 КБ, сообщение — до 500 символов', () => {
    const { report, bodies } = setup();
    const e = new Error('m'.repeat(900));
    e.stack = 's'.repeat(5000);
    report(e);
    expect(bodies[0]!.stack).toHaveLength(2048);
    expect(bodies[0]!.message).toHaveLength(500);
  });

  it('одна и та же ошибка — один раз за сессию, и после перезагрузки страницы тоже', () => {
    const { report, bodies, storage } = setup();
    expect(report('same')).toBe(true);
    expect(report('same')).toBe(false);
    expect(report(new Error('other'))).toBe(true);
    expect(bodies).toHaveLength(2);
    const again = createReporter({ send: () => bodies.push({} as ErrReport), storage, ver: '', owner: () => false, href: () => '', ua: '' });
    expect(again('same')).toBe(false);
    expect(bodies).toHaveLength(2);
  });

  it(`не больше ${LIMIT} отправок на страницу`, () => {
    const { report, bodies } = setup();
    for (let i = 0; i < 10; i++) report(new Error('e' + i));
    expect(bodies).toHaveLength(LIMIT);
  });

  it('шум не отправляется', () => {
    const { report, bodies } = setup();
    expect(report(null, '')).toBe(false);
    expect(report(null, 'Script error.')).toBe(false);
    expect(report('ResizeObserver loop completed with undelivered notifications.')).toBe(false);
    const ext = new Error('x');
    ext.stack = 'Error: x\n at chrome-extension://abc/content.js:1:1';
    expect(report(ext)).toBe(false);
    expect(bodies).toEqual([]);
    expect(isNoise('real', '')).toBe(false);
  });

  it('не-Error причины: строка, объект, циклический объект; запасное сообщение', () => {
    const { report, bodies } = setup();
    report({ code: 1 });
    const cyc: Record<string, unknown> = {};
    cyc.self = cyc;
    report(cyc);
    report(undefined, 'unhandledrejection');
    expect(bodies.map((b) => b.message)).toEqual(['{"code":1}', '[object Object]', 'unhandledrejection']);
  });

  it('сломанное хранилище и отправка не роняют страницу', () => {
    const { report } = setup({
      storage: {
        getItem: () => '{bad',
        setItem: () => {
          throw new Error('quota');
        },
      },
      send: () => {
        throw new Error('net');
      },
    });
    expect(report('a')).toBe(true);
    const r2 = createReporter({ send: () => {}, storage: memStorage({ mafErrSeen: '{"a":1}' }), ver: '', owner: () => false, href: () => '', ua: '' });
    expect(r2('a')).toBe(true);
    const r3 = createReporter({ send: () => {}, ver: '', owner: () => false, href: () => '', ua: '' });
    expect(r3('a')).toBe(true);
  });

  it('cleanUrl, hash, verFromUrl', () => {
    expect(cleanUrl('https://a.b/p?x=1#h')).toBe('https://a.b/p#h');
    expect(cleanUrl('not a url')).toBe('');
    expect(hash('a')).toBe(hash('a'));
    expect(hash('a')).not.toBe(hash('b'));
    expect(verFromUrl('https://s/assets/index-AbC1.js?v=1')).toBe('index-AbC1');
    expect(verFromUrl('')).toBe('');
  });

  it('beacon: sendBeacon, а если он отказал — fetch keepalive', () => {
    const f = vi.fn(() => Promise.resolve(new Response(null)));
    const ok = { sendBeacon: vi.fn(() => true) } as unknown as Navigator;
    beacon('{}', ok, f as unknown as typeof fetch);
    expect(f).not.toHaveBeenCalled();
    beacon('{}', { sendBeacon: () => false } as unknown as Navigator, f as unknown as typeof fetch);
    beacon('{}', {} as Navigator, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f).toHaveBeenCalledWith('/api/err', expect.objectContaining({ method: 'POST', keepalive: true, body: '{}' }));
    const bad = vi.fn(() => Promise.reject(new Error('offline')));
    expect(() => beacon('{}', {} as Navigator, bad as unknown as typeof fetch)).not.toThrow();
  });

  describe('installErrorReporting', () => {
    afterEach(() => vi.restoreAllMocks());

    it('ловит error и unhandledrejection, reportError — из error boundary', () => {
      sessionStorage.clear();
      const sent: string[] = [];
      Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: (_u: string, b: string) => (sent.push(b), true) });
      (window as unknown as { __OWNER__: boolean }).__OWNER__ = true;
      installErrorReporting(window, 'index-test');
      window.dispatchEvent(new ErrorEvent('error', { error: new Error('global'), message: 'global' }));
      const rej = new Event('unhandledrejection') as Event & { reason: unknown };
      rej.reason = new Error('rejected');
      window.dispatchEvent(rej);
      reportError(new Error('boundary'));
      const got = sent.map((s) => JSON.parse(s) as ErrReport);
      expect(got.map((b) => b.message)).toEqual(['Error: global', 'Error: rejected', 'Error: boundary']);
      expect(got[0]).toMatchObject({ ver: 'index-test', owner: true });
      (window as unknown as { __OWNER__: boolean }).__OWNER__ = false;
    });

    it('без доступа к sessionStorage работает', () => {
      const w = new EventTarget() as unknown as Window;
      Object.defineProperties(w, {
        sessionStorage: {
          get: () => {
            throw new Error('denied');
          },
        },
        navigator: { value: { userAgent: 'x', sendBeacon: () => true } },
        location: { value: { href: 'https://a.b/' } },
      });
      const r = installErrorReporting(w);
      expect(r('x')).toBe(true);
    });
  });
});
