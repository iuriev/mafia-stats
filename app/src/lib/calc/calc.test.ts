// Расчёты в воркере: обработчик сообщений (host.ts), клиент (client.ts) с поддельным Worker'ом — в jsdom его нет.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NickCtx, RawData } from '../types';
import { createCalc } from './client';
import { createHost, type FromWorker, type ToWorker } from './host';

type Q = { x: number };
const D1 = { G: [], PL: {} } as unknown as RawData;
const D2 = { G: [], PL: {} } as unknown as RawData;
const ctx = (D: RawData, v: number): NickCtx => ({ D, OV: { a: v }, v });
/** Расчёт: x + версия правок (видно, с каким контекстом посчитано). */
const compute = vi.fn((c: NickCtx, q: Q) => q.x * 10 + c.v);

describe('host', () => {
  it('без init — ошибка; init хранит D, следующий init без D только меняет правки', () => {
    const h = createHost(compute, 'тест');
    expect(h({ t: 'run', id: 1, q: { x: 1 } })).toEqual({ t: 'fail', id: 1, e: 'тест: нет данных' });
    expect(h({ t: 'init', v: 1, OV: {}, D: D1 })).toBeNull();
    expect(h({ t: 'run', id: 2, q: { x: 1 } })).toMatchObject({ t: 'done', id: 2, r: 11 });
    h({ t: 'init', v: 3, OV: {} });
    const r = h({ t: 'run', id: 3, q: { x: 2 } });
    expect(r).toMatchObject({ t: 'done', r: 23 });
    expect(compute.mock.calls.at(-1)![0].D).toBe(D1);
  });
  it('исключение в расчёте → fail с текстом', () => {
    const h = createHost(() => {
      throw new Error('бум');
    }, 'x');
    h({ t: 'init', v: 1, OV: {}, D: D1 });
    expect(h({ t: 'run', id: 1, q: {} })).toEqual({ t: 'fail', id: 1, e: 'x: Error: бум' });
  });
});

/** Поддельный Worker: запоминает сообщения, отвечает по команде через настоящий host. */
class FakeWorker extends EventTarget {
  sent: ToWorker<Q>[] = [];
  host = createHost(compute);
  terminated = false;
  postMessage(m: ToWorker<Q>) {
    this.sent.push(structuredClone(m));
  }
  terminate() {
    this.terminated = true;
  }
  /** Обработать все сообщения и ответить на run. */
  flush() {
    const ms = this.sent.splice(0);
    for (const m of ms) {
      const out = this.host(m);
      if (out) this.dispatchEvent(new MessageEvent<FromWorker<number>>('message', { data: out }));
    }
  }
  runs() {
    return this.sent.filter((m) => m.t === 'run').map((m) => (m as { q: Q }).q.x);
  }
}

describe('client', () => {
  let w: FakeWorker;
  const spawn = vi.fn(() => (w = new FakeWorker()) as unknown as Worker);
  beforeEach(() => {
    vi.useFakeTimers();
    spawn.mockClear();
    compute.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('данные — один раз на версию: D только при смене data.json, правки — при смене v', async () => {
    const c = createCalc({ spawn, compute });
    const p1 = c.run(ctx(D1, 1), { x: 1 });
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(w.sent.map((m) => m.t)).toEqual(['init', 'run']);
    expect(w.sent[0]).toMatchObject({ t: 'init', v: 1, D: D1 });
    w.flush();
    expect(await p1).toBe(11);

    const p2 = c.run(ctx(D1, 1), { x: 2 });
    expect(w.sent.map((m) => m.t)).toEqual(['run']); // та же версия — без init
    w.flush();
    expect(await p2).toBe(21);

    const p3 = c.run(ctx(D1, 2), { x: 3 });
    expect(w.sent[0]).toEqual({ t: 'init', v: 2, OV: { a: 2 } }); // правки без D
    w.flush();
    expect(await p3).toBe(32);

    const p4 = c.run(ctx(D2, 2), { x: 4 });
    expect(w.sent[0]).toMatchObject({ t: 'init', v: 2, D: D2 }); // новый data.json
    w.flush();
    expect(await p4).toBe(42);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(compute).toHaveBeenCalledTimes(4); // всё — в «воркере»
    expect(c.inWorker).toBe(true);
  });

  it('пока идёт расчёт, ждёт только самый свежий запрос; вытесненные получают undefined', async () => {
    const c = createCalc({ spawn, compute });
    const a = c.run(ctx(D1, 1), { x: 1 });
    const b = c.run(ctx(D1, 1), { x: 2 });
    const d = c.run(ctx(D1, 1), { x: 3 });
    expect(await b).toBeUndefined();
    expect(w.runs()).toEqual([1]);
    w.flush(); // ответ на 1 → отправляется 3
    expect(await a).toBe(11);
    expect(w.runs()).toEqual([3]);
    w.flush();
    expect(await d).toBe(31);
  });

  it('файл воркера не загрузился (error) → расчёт в основном потоке, и дальше тоже', async () => {
    const c = createCalc({ spawn, compute });
    const a = c.run(ctx(D1, 1), { x: 1 });
    const b = c.run(ctx(D1, 1), { x: 2 });
    w.dispatchEvent(new Event('error', { cancelable: true }));
    expect(w.terminated).toBe(true);
    expect(c.inWorker).toBe(false);
    await vi.runAllTimersAsync();
    expect(await a).toBe(11);
    expect(await b).toBe(21);
    const d = c.run(ctx(D1, 1), { x: 5 });
    await vi.runAllTimersAsync();
    expect(await d).toBe(51);
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('Worker не создаётся (нет поддержки) → основной поток', async () => {
    const c = createCalc({
      spawn: () => {
        throw new Error('no Worker');
      },
      compute,
    });
    const a = c.run(ctx(D1, 4), { x: 1 });
    await vi.runAllTimersAsync();
    expect(await a).toBe(14);
    expect(c.inWorker).toBe(false);
  });

  it('ошибка расчёта в воркере → пересчёт этого запроса в основном потоке', async () => {
    const c = createCalc({ spawn, compute });
    const a = c.run(ctx(D1, 1), { x: 1 });
    w.sent.splice(0);
    w.dispatchEvent(new MessageEvent('message', { data: { t: 'fail', id: 1, e: 'x' } }));
    await vi.runAllTimersAsync();
    expect(await a).toBe(11);
    expect(c.inWorker).toBe(true);
  });
});
