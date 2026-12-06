// Сторона Web Worker'а для тяжёлых расчётов: данные (data.json + правки ников) приходят один раз на версию
// сообщением init, дальше — только запросы run. Сам расчёт — чистая функция compute(ctx, q); обёртка тонкая,
// чтобы её же можно было вызвать в основном потоке (запасной путь в client.ts) и проверить в тестах без Worker.
import type { NickCtx, NickOverrides, RawData } from '../types';

/** В воркер: init — данные (D только когда сменился сам data.json, иначе одни правки ников с версией v); run — расчёт. */
export type ToWorker<Q> = { t: 'init'; v: number; OV: NickOverrides; D?: RawData } | { t: 'run'; id: number; q: Q };
/** Из воркера: результат с временем расчёта внутри воркера (мс) или ошибка (тогда клиент считает сам). */
export type FromWorker<R> = { t: 'done'; id: number; r: R; ms: number } | { t: 'fail'; id: number; e: string };

/** Обработчик сообщений воркера: хранит контекст ников между запросами. name — подпись в тексте ошибок. */
export function createHost<Q, R>(compute: (c: NickCtx, q: Q) => R, name = 'calc'): (m: ToWorker<Q>) => FromWorker<R> | null {
  let D: RawData | null = null;
  let ctx: NickCtx | null = null;
  return (m) => {
    if (m.t === 'init') {
      if (m.D) D = m.D;
      // новый объект на каждую версию: по нему кэшируются makeKey/selectGames (как ctx в stores/data.ts)
      ctx = D ? { D, OV: m.OV, v: m.v } : null;
      return null;
    }
    if (!ctx) return { t: 'fail', id: m.id, e: name + ': нет данных' };
    const t0 = performance.now();
    try {
      const r = compute(ctx, m.q);
      return { t: 'done', id: m.id, r, ms: performance.now() - t0 };
    } catch (e) {
      return { t: 'fail', id: m.id, e: name + ': ' + String(e) };
    }
  };
}

/** Подключить обработчик к глобальному объекту воркера (вызывается в *.worker.ts). */
export function serve<Q, R>(compute: (c: NickCtx, q: Q) => R, name: string): void {
  const handle = createHost(compute, name);
  const scope = self as unknown as { onmessage: ((e: MessageEvent<ToWorker<Q>>) => void) | null; postMessage: (m: FromWorker<R>) => void };
  scope.onmessage = (e) => {
    const out = handle(e.data);
    if (out) scope.postMessage(out);
  };
}
