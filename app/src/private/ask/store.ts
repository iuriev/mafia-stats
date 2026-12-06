// Состояние «Спросить»: разговор, «думаю/считаю», флаг «нет ключа на сервере» и цикл запросов к /api/ask
// с инструментом run_analysis (до 8 шагов). Перенос CH/send() из site/private.js.
// Разговор сбрасывается кнопкой «Новый разговор» и при смене игрока (подписка на useSettings);
// ответ, пришедший после сброса, никуда не пишется (у каждого запуска свой номер).
import { create } from 'zustand';
import type { Game, PlayerKey, RawData, SrcFilter } from '../../lib/types';
import { loadAllVideos, videoOf } from '../../stores/videos';
import { useSettings } from '../../stores/settings';
import { askErrCode, sysText, toolData, TOOLS } from './lib';
import { runCode } from './runCode';

export interface Msg {
  role: 'user' | 'assistant';
  /** Текст вопроса или ответа Claude (не переводится). */
  content: string;
  err?: boolean;
  /** Служебная фраза (русский — ключ перевода) вместо ответа Claude. */
  note?: string;
  /** Подробность после служебной фразы (текст ошибки). */
  detail?: string;
}

interface AskState {
  log: Msg[];
  busy: boolean;
  /** На сервере нет ключа Anthropic API. */
  off: boolean;
  /** «Думаю…» / «Считаю по играм…» (русский — ключ перевода). */
  status: string;
}

export const useAsk = create<AskState>()(() => ({ log: [], busy: false, off: false, status: '' }));

/** Что нужно для вопроса: выборка и фильтры в момент отправки. */
export interface AskCtx {
  D: Pick<RawData, 'PL'>;
  A: Game[];
  me: PlayerKey;
  src: SrcFilter;
  period: string;
  uk: boolean;
}

let run = 0;
let ctl: AbortController | null = null;

/** Новый разговор: прервать запрос и очистить (флаг «нет ключа» остаётся). */
export function resetAsk(): void {
  run++;
  ctl?.abort();
  ctl = null;
  useAsk.setState({ log: [], busy: false, status: '' });
}

// Смена выбранного игрока (старый CH.log=[]): разговор шёл про прежнего «я».
useSettings.subscribe((st, prev) => {
  if (st.S.me !== prev.S.me) resetAsk();
});

interface Block {
  type: string;
  text?: string;
  id?: string;
  input?: { code?: string };
}
interface Reply {
  content?: Block[];
  stop_reason?: string;
  error?: string;
}
class AskError extends Error {
  code: string;
  constructor(msg: string, code: string) {
    super(msg);
    this.code = code;
  }
}

export async function send(q0: string, c: AskCtx): Promise<void> {
  const q = q0.trim();
  if (!q || useAsk.getState().busy) return;
  const my = ++run;
  const live = () => my === run;
  const setA = (p: Partial<Msg>) => live() && useAsk.setState((s) => ({ log: [...s.log.slice(0, -1), { ...s.log[s.log.length - 1]!, ...p }] }));
  const setStatus = (status: string) => live() && useAsk.setState({ status });

  useAsk.setState((s) => ({ log: [...s.log, { role: 'user', content: q }, { role: 'assistant', content: '' }], busy: true, status: 'Думаю…' }));
  await loadAllVideos();
  if (!live()) return;
  const TD = toolData(c.D, c.A, videoOf);
  const SYS = sysText({ ...c, TD });
  const hist = useAsk
    .getState()
    .log.slice(0, -1)
    .filter((m) => !m.err)
    .map((m) => ({ role: m.role, content: m.content }));
  hist[0] = { role: 'user', content: SYS + '\n\nВопрос: ' + hist[0]!.content };
  ctl = new AbortController();
  const signal = ctl.signal;
  const call = async (messages: unknown[]): Promise<Reply> => {
    const r = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages, tools: TOOLS }),
      signal,
    });
    const j = (await r.json().catch(() => ({}))) as Reply;
    if (!r.ok) throw new AskError(j.error || 'HTTP ' + r.status, askErrCode(r.status, j.error));
    return j;
  };
  let answer = '';
  try {
    let msgs: unknown[] = hist;
    for (let step = 0; step < 8; step++) {
      const j = await call(msgs);
      if (!live()) return;
      const content = j.content || [];
      const txt = content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();
      if (txt) setA({ content: (answer = txt) });
      if (j.stop_reason !== 'tool_use') break;
      msgs = [...msgs, { role: 'assistant', content }];
      const res = [];
      for (const b of content.filter((x) => x.type === 'tool_use')) {
        setStatus('Считаю по играм…');
        let out: string;
        let err = false;
        try {
          out = await runCode(b.input?.code ?? '', TD, String(c.me));
        } catch (x) {
          out = 'Ошибка: ' + (x as Error).message;
          err = true;
        }
        res.push({ type: 'tool_result', tool_use_id: b.id, content: out, is_error: err });
      }
      if (!live()) return;
      msgs = [...msgs, { role: 'user', content: res }];
      setStatus('Думаю…');
    }
    if (!answer) setA({ content: 'Пустой ответ', note: 'Пустой ответ' });
  } catch (e) {
    if (!live()) return;
    const x = e as AskError;
    if (x.code === 'no_key') {
      useAsk.setState((s) => ({ off: true, log: s.log.slice(0, -2), busy: false, status: '' }));
      return;
    }
    const note =
      x.name === 'AbortError'
        ? 'Остановлено.'
        : x.code === 'rate_limited'
          ? 'Слишком много запросов подряд, подожди минуту.'
          : x.code === 'not_granted'
            ? 'Сессия истекла — войди заново.'
            : 'Ошибка:';
    setA(note === 'Ошибка:' ? { err: true, note, detail: x.message } : { err: true, note });
  }
  if (live()) useAsk.setState({ busy: false, status: '' });
}
