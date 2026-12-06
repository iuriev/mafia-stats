// Запуск кода модели (тело функции (games, ME)) в отдельном Web Worker из Blob: страница не блокируется,
// бесконечный цикл обрывается через 6 с. Результат — JSON, обрезанный до 7000 символов. Перенос runCode из site/private.js;
// ME теперь передаётся сообщением, а не вклеивается в текст воркера.

/** Текст воркера. */
export const WORKER_SRC = `onmessage=e=>{try{const f=new Function('games','ME',e.data.c);const r=f(e.data.g,e.data.me);postMessage({ok:1,r:JSON.stringify(r===undefined?null:r)})}catch(x){postMessage({ok:0,e:String(x)})}}`;
export const TIMEOUT = 6000;
export const MAX_OUT = 7000;

export function runCode(code: string, games: unknown, me: string, timeout = TIMEOUT): Promise<string> {
  return new Promise((res, rej) => {
    let w: Worker;
    let url = '';
    try {
      url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      w = new Worker(url);
    } catch {
      if (url) URL.revokeObjectURL(url);
      rej(new Error('worker unavailable'));
      return;
    }
    const t = setTimeout(() => {
      w.terminate();
      URL.revokeObjectURL(url);
      rej(new Error('timeout 6s'));
    }, timeout);
    w.onmessage = (m: MessageEvent<{ ok: number; r?: string; e?: string }>) => {
      clearTimeout(t);
      w.terminate();
      URL.revokeObjectURL(url);
      if (m.data.ok) res((m.data.r || 'null').slice(0, MAX_OUT));
      else rej(new Error(m.data.e));
    };
    w.onerror = (e) => {
      clearTimeout(t);
      w.terminate();
      URL.revokeObjectURL(url);
      rej(new Error(e.message || 'worker error'));
    };
    w.postMessage({ c: code, g: games, me });
  });
}
