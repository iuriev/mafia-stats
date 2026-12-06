// runCode: воркер из Blob получает код, игры и ME; результат — JSON до 7000 символов; ошибки и таймаут.
// В jsdom нет Worker — подменяем классом, который выполняет тот же текст воркера (WORKER_SRC) в этом потоке.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCode, WORKER_SRC } from './runCode';

const made: { url: string; msgs: unknown[]; terminated: boolean }[] = [];
let silent = false;

class FakeWorker {
  onmessage: ((m: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  rec: (typeof made)[number];
  constructor(url: string) {
    this.rec = { url, msgs: [], terminated: false };
    made.push(this.rec);
  }
  postMessage(data: unknown) {
    this.rec.msgs.push(data);
    if (silent) return;
    const handler = new Function('postMessage', `let onmessage;${WORKER_SRC};return onmessage;`)((r: unknown) =>
      queueMicrotask(() => this.onmessage?.({ data: r })),
    ) as (e: { data: unknown }) => void;
    handler({ data });
  }
  terminate() {
    this.rec.terminated = true;
  }
}

beforeEach(() => {
  made.length = 0;
  silent = false;
  vi.stubGlobal('Worker', FakeWorker);
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('runCode', () => {
  const games = [
    { id: 'a', seats: [{ player: '5686', role: 'don' }] },
    { id: 'b', seats: [{ player: '1', role: 'don' }] },
  ];

  it('выполняет тело функции с games и ME, отдаёт JSON', async () => {
    const r = await runCode('return games.filter(g=>g.seats.some(s=>s.player===ME&&s.role==="don")).map(g=>g.id);', games, '5686');
    expect(r).toBe('["a"]');
    expect(made[0]!.url).toBe('blob:test');
    expect(made[0]!.msgs[0]).toEqual({ c: expect.any(String), g: games, me: '5686' });
    expect(made[0]!.terminated).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });

  it('undefined → null, длинный ответ обрезается до 7000', async () => {
    expect(await runCode('let x=1;', [], '1')).toBe('null');
    expect(await runCode('return "x".repeat(9000);', [], '1')).toHaveLength(7000);
  });

  it('ME с кавычкой (ник fiim) не ломает воркер', async () => {
    expect(await runCode('return ME;', [], "f:O'Neil")).toBe('"f:O\'Neil"');
  });

  it('ошибка кода → reject с текстом ошибки', async () => {
    await expect(runCode('return nope.x;', [], '1')).rejects.toThrow(/nope/);
  });

  it('таймаут 6 с: воркер останавливается', async () => {
    vi.useFakeTimers();
    silent = true;
    const p = runCode('while(true){}', [], '1');
    const done = expect(p).rejects.toThrow('timeout 6s');
    vi.advanceTimersByTime(6000);
    await done;
    expect(made[0]!.terminated).toBe(true);
  });

  it('нет Worker → worker unavailable', async () => {
    vi.stubGlobal('Worker', undefined);
    await expect(runCode('return 1', [], '1')).rejects.toThrow('worker unavailable');
  });
});
