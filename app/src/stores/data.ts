// Данные сайта: D (data.json), правки ников OV (localStorage mafOV + D.OV + /api/nickmap), версия правок,
// флаг владельца и состояние загрузки с прогрессом в КБ — как boot() в site/index.html.
import { create } from 'zustand';
import type { NickCtx, NickOverrides, RawData } from '../lib/types';
import { privateHooks } from '../views/registry';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface DataStore {
  D: RawData | null;
  OV: NickOverrides;
  /** Версия правок ников (OVV): растёт при каждой смене OV. */
  OVV: number;
  /** Контекст для lib/: новый объект на каждую версию правок. */
  ctx: NickCtx | null;
  OWNER: boolean;
  /** Сервер правок пуст, а локальные правки есть, но приватный модуль (saveOV) ещё не загружен: он запишет их при загрузке. */
  pushOV: boolean;
  status: Status;
  /** Загружено и всего байт data.json (total = 0, если сервер не сказал). */
  got: number;
  total: number;
  /** Заменить правки ников (версия растёт, mafOV обновляется). */
  setOV: (ov: NickOverrides) => void;
}

const readOV = (): NickOverrides => {
  try {
    return JSON.parse(localStorage.getItem('mafOV') || '{}') as NickOverrides;
  } catch {
    return {};
  }
};
const writeOV = (ov: NickOverrides) => {
  try {
    localStorage.setItem('mafOV', JSON.stringify(ov));
  } catch {
    /* ничего */
  }
};
const mkCtx = (D: RawData | null, OV: NickOverrides, v: number): NickCtx | null => (D ? { D, OV, v } : null);

export const useData = create<DataStore>()((set, get) => ({
  D: null,
  OV: readOV(),
  OVV: 0,
  ctx: null,
  OWNER: typeof window !== 'undefined' && window.__OWNER__ === true,
  pushOV: false,
  status: 'idle',
  got: 0,
  total: 0,
  setOV: (OV) => {
    const v = get().OVV + 1;
    writeOV(OV);
    set({ OV, OVV: v, ctx: mkCtx(get().D, OV, v) });
  },
}));

/** Загрузить данные по адресу с хэшем из index.html (window.__DATA__: immutable, совпадает с <link rel="preload"> —
 *  тот же адрес, mode и credentials, поэтому ответ preload переиспользуется). Запасной адрес — fallback: в vite dev
 *  и тестах __DATA__ нет, а вкладка, открытая до деплоя, может спросить уже удалённую версию (404). */
export async function fetchVersioned(key: 'data' | 'videos', fallback: string): Promise<Response> {
  const url = typeof window !== 'undefined' ? window.__DATA__?.[key] : undefined;
  if (url) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return r;
  }
  const r = await fetch(fallback);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}

/** Загрузка data.json с прогрессом, затем серверные правки ников. Повторный вызов ничего не делает. */
export async function boot(): Promise<void> {
  const st = useData.getState();
  if (st.status !== 'idle') return;
  useData.setState({ status: 'loading', got: 0, total: 0 });
  try {
    const r = await fetchVersioned('data', 'data.json');
    const total = +(r.headers.get('content-length') || 0) || 0;
    let D: RawData;
    if (r.body) {
      const rd = r.body.getReader();
      const parts: Uint8Array[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        useData.setState({ got, total });
      }
      const buf = new Uint8Array(got);
      let o = 0;
      for (const p of parts) {
        buf.set(p, o);
        o += p.length;
      }
      D = JSON.parse(new TextDecoder().decode(buf)) as RawData;
    } else {
      D = (await r.json()) as RawData;
    }
    let { OV, OVV } = useData.getState();
    if (D.OV && typeof D.OV === 'object') {
      OV = { ...D.OV, ...OV };
      OVV++;
    }
    useData.setState({ D, OV, OVV, ctx: mkCtx(D, OV, OVV), status: 'ready' });
  } catch {
    useData.setState({ status: 'error' });
  }
  try {
    const r = await fetch('/api/nickmap');
    if (r.ok) {
      const j = (await r.json()) as { ov?: NickOverrides; storage?: string };
      const { D, OV, OWNER } = useData.getState();
      if (j.ov && typeof j.ov === 'object') useData.getState().setOV({ ...((D && D.OV) || {}), ...j.ov });
      else if (j.storage === 'kv' && OWNER && Object.keys(OV).length) {
        if (privateHooks.saveOV) void privateHooks.saveOV();
        else useData.setState({ pushOV: true });
      }
    }
  } catch {
    /* сервер правок недоступен — остаются локальные */
  }
}
