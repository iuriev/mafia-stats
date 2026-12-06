// Помощники для тестов оболочки: сброс сторов, подмена fetch фикстурой.
import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import i18n from '../i18n';
import { useData } from '../stores/data';
import { loadSettings, useSettings } from '../stores/settings';
import { useUi } from '../stores/ui';
import { useRegistry } from '../views/registry';
import { FIXTURE } from './golden';

const init = { data: useData.getState(), reg: useRegistry.getState() };

export async function resetApp({ owner = false, mobile = false, hash = '' } = {}) {
  localStorage.clear();
  history.replaceState(null, '', '/' + (hash ? '#' + hash : ''));
  (globalThis as unknown as { __setMobile: (v: boolean) => void }).__setMobile(mobile);
  useData.setState({ ...init.data, OV: {}, OWNER: owner }, true);
  useRegistry.setState({ ...init.reg }, true);
  useSettings.setState({ S: loadSettings() });
  useUi.setState({ navOpen: false, keepNav: false, focusGame: null });
  document.body.className = '';
  await i18n.changeLanguage('ru');
}

/** fetch: data.json — фикстура (потоком, с content-length), /api/nickmap — 404. */
export function stubFetch() {
  const body = readFileSync(FIXTURE);
  const f = vi.fn(async (url: string | URL) => {
    const u = String(url);
    if (u.endsWith('data.json')) return new Response(new Uint8Array(body), { headers: { 'content-length': String(body.length) } });
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', f);
  return f;
}
