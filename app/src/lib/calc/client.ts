// Клиент расчётов в Web Worker'е (сторона страницы). Воркер создаётся при первом запросе; data.json уходит в него
// один раз (и снова — только если сменился сам объект данных), правки ников — при смене их версии ctx.v.
// Отмена устаревших: в воркере одновременно не больше одного расчёта; пока он идёт, ждёт только самый свежий
// запрос, а вытесненный сразу получает undefined (результат не нужен). Ответ на уже ненужный запрос отбрасывает
// хук (useCalc.ts) — по своему ключу.
// Запасной путь: воркер не создался (нет Worker, старый браузер, CSP, 404 файла) или упал — тот же compute()
// считается в основном потоке (как было до воркера), и дальше уже всегда там.
import type { NickCtx, RawData } from '../types';
import type { FromWorker, ToWorker } from './host';

export interface Calc<Q, R> {
  /** Посчитать; undefined — запрос вытеснен более свежим. */
  run(ctx: NickCtx, q: Q): Promise<R | undefined>;
  /** Считать ли в воркере (false — запасной путь в основном потоке). Для тестов и замеров. */
  readonly inWorker: boolean;
}

interface Opts<Q, R> {
  /** new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' }) — литералом, иначе Vite не соберёт воркер. */
  spawn: () => Worker;
  /** Тот же расчёт, что в воркере: для запасного пути. */
  compute: (c: NickCtx, q: Q) => R;
}

interface Job<Q, R> {
  id: number;
  ctx: NickCtx;
  q: Q;
  ok: (r: R | undefined) => void;
  bad: (e: unknown) => void;
}

export function createCalc<Q, R>({ spawn, compute }: Opts<Q, R>): Calc<Q, R> {
  let w: Worker | null = null;
  let dead = false;
  let sentD: RawData | null = null;
  let sentV = NaN;
  let seq = 0;
  let cur: Job<Q, R> | null = null;
  let next: Job<Q, R> | null = null;

  /** В основном потоке, но после отрисовки текущего кадра (индикатор успевает появиться). */
  const local = (j: Job<Q, R>) =>
    setTimeout(() => {
      try {
        j.ok(compute(j.ctx, j.q));
      } catch (e) {
        j.bad(e);
      }
    }, 0);

  const fail = () => {
    dead = true;
    w?.terminate();
    w = null;
    const left = [cur, next];
    cur = next = null;
    for (const j of left) if (j) local(j);
  };

  const send = (j: Job<Q, R>) => {
    cur = j;
    const { D, OV, v } = j.ctx;
    try {
      if (D !== sentD || v !== sentV) {
        const m: ToWorker<Q> = D !== sentD ? { t: 'init', v, OV, D } : { t: 'init', v, OV };
        w!.postMessage(m);
        sentD = D;
        sentV = v;
      }
      w!.postMessage({ t: 'run', id: j.id, q: j.q } satisfies ToWorker<Q>);
    } catch {
      fail(); // DataCloneError и т. п.
    }
  };

  const onMessage = (e: MessageEvent<FromWorker<R>>) => {
    const m = e.data;
    const j = cur;
    if (!j || m.id !== j.id) return;
    cur = null;
    if (m.t === 'done') {
      // время расчёта внутри воркера — для замеров (DevTools → Performance → Timings)
      performance.mark?.('calc-worker', { detail: m.ms });
      j.ok(m.r);
    }
    else local(j); // ошибка в воркере — посчитать здесь (ошибка расчёта всплывёт как раньше)
    if (next) {
      const n = next;
      next = null;
      send(n);
    }
  };

  const ready = (): boolean => {
    if (dead) return false;
    if (w) return true;
    try {
      w = spawn();
    } catch {
      dead = true;
      return false;
    }
    w.addEventListener('message', onMessage as EventListener);
    // Файл воркера не загрузился (404, CSP, нет поддержки module-воркеров) — асинхронное событие error, не исключение.
    w.addEventListener('error', (e) => {
      e.preventDefault();
      fail();
    });
    w.addEventListener('messageerror', fail);
    return true;
  };

  return {
    get inWorker() {
      return !dead;
    },
    run(ctx, q) {
      return new Promise<R | undefined>((ok, bad) => {
        const j: Job<Q, R> = { id: ++seq, ctx, q, ok, bad };
        if (!ready()) return void local(j);
        if (cur) {
          next?.ok(undefined);
          next = j;
        } else send(j);
      });
    },
  };
}
