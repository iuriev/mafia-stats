import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApp } from '../test/app';
import { FIXTURE } from '../test/golden';
import { boot, fetchVersioned, useData } from './data';
import { loadSettings } from './settings';

afterEach(() => vi.unstubAllGlobals());

describe('mafS2', () => {
  it('Object.assign(defaults, saved): свои поля сохраняются, ne сбрасывается', () => {
    localStorage.setItem('mafS2', JSON.stringify({ src: 'f', ne: 'x', nsk: 'g', nsd: -1 }));
    const S = loadSettings();
    expect(S).toMatchObject({ src: 'f', per: 'all', ne: null, nsk: 'g', nsd: -1, glim: 40 });
  });
  it('битый JSON — значения по умолчанию', () => {
    localStorage.setItem('mafS2', '{');
    expect(loadSettings().src).toBe('if');
  });
  it('источник: по умолчанию imafia + fiim; старое сохранённое «Всё» (без srcv) — тоже imafia + fiim', () => {
    localStorage.removeItem('mafS2');
    expect(loadSettings()).toMatchObject({ src: 'if', srcv: 1 });
    localStorage.setItem('mafS2', JSON.stringify({ src: 'all', per: '2026' }));
    expect(loadSettings()).toMatchObject({ src: 'if', per: '2026', srcv: 1 });
    localStorage.setItem('mafS2', JSON.stringify({ src: 'f' }));
    expect(loadSettings().src).toBe('f');
    // «Всё», выбранное уже с emotion, остаётся
    localStorage.setItem('mafS2', JSON.stringify({ src: 'all', srcv: 1 }));
    expect(loadSettings().src).toBe('all');
  });
});

describe('boot: правки ников', () => {
  it('mafOV поверх D.OV, затем ответ /api/nickmap поверх D.OV и запись в mafOV', async () => {
    await resetApp();
    localStorage.setItem('mafOV', JSON.stringify({ Notsure: 5686 }));
    useData.setState({ OV: JSON.parse(localStorage.getItem('mafOV')!) });
    const body = readFileSync(FIXTURE);
    const D = JSON.parse(body.toString());
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string) => {
        if (String(u).endsWith('data.json')) return new Response(new Uint8Array(body));
        await gate;
        return new Response(JSON.stringify({ ov: { Creatine: 5673 }, storage: 'kv' }));
      }),
    );
    const p = boot();
    await vi.waitFor(() => expect(useData.getState().status).toBe('ready'));
    expect(useData.getState().OV).toEqual({ ...D.OV, Notsure: 5686 });
    const v1 = useData.getState().OVV;
    release();
    await p;
    expect(useData.getState().OV).toEqual({ ...D.OV, Creatine: 5673 });
    expect(useData.getState().OVV).toBe(v1 + 1);
    expect(useData.getState().ctx!.v).toBe(v1 + 1);
    expect(JSON.parse(localStorage.getItem('mafOV')!)).toEqual({ ...D.OV, Creatine: 5673 });
  });
});

describe('fetchVersioned: версии данных из index.html', () => {
  afterEach(() => {
    delete window.__DATA__;
  });
  const stub = (status: Record<string, number>) => {
    const f = vi.fn(async (u: string) => new Response(u, { status: status[u] ?? 200 }));
    vi.stubGlobal('fetch', f);
    return f;
  };
  it('есть window.__DATA__ — грузит копию с хэшем', async () => {
    window.__DATA__ = { data: '/assets/data-0123456789.json', videos: '/assets/videos-abcdef0123.json' };
    const f = stub({});
    expect(await (await fetchVersioned('videos', '/videos.json')).text()).toBe('/assets/videos-abcdef0123.json');
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('копия пропала (вкладка открыта до деплоя) — запасной адрес', async () => {
    window.__DATA__ = { data: '/assets/data-0123456789.json', videos: '/assets/videos-abcdef0123.json' };
    stub({ '/assets/data-0123456789.json': 404 });
    expect(await (await fetchVersioned('data', 'data.json')).text()).toBe('data.json');
  });
  it('нет window.__DATA__ (vite dev) — запасной адрес; его ошибка — исключение', async () => {
    const f = stub({ '/videos.json': 500 });
    await expect(fetchVersioned('videos', '/videos.json')).rejects.toThrow('HTTP 500');
    expect(f).toHaveBeenCalledTimes(1);
  });
});
