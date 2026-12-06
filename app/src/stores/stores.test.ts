import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApp } from '../test/app';
import { FIXTURE } from '../test/golden';
import { boot, useData } from './data';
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
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      if (String(u).endsWith('data.json')) return new Response(new Uint8Array(body));
      await gate;
      return new Response(JSON.stringify({ ov: { Creatine: 5673 }, storage: 'kv' }));
    }));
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
