// «Ники»: плитки, фильтр, поиск (с задержкой), «Изменить» → выбор → OV, «Сбросить», «Подтвердить» предложения,
// статус сохранения, сброс кэшей выборок после правки; гонка /api/nickmap и загрузки приватного модуля.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { makeKey, mapNick, roster } from '../../lib/players';
import type { RawSeat } from '../../lib/types';
import { selectGames } from '../../lib/select';
import { boot, useData } from '../../stores/data';
import { useSettings } from '../../stores/settings';
import { resetApp } from '../../test/app';
import { FIXTURE, fixture } from '../../test/golden';
import { privateHooks } from '../../views/registry';
import { linkFilter, linkRows } from '../lib/linkTable';
import { useNickSave } from './save';

afterEach(() => vi.unstubAllGlobals());

/** fetch: data.json — фикстура; GET /api/nickmap — nick; PUT — put (статус). */
function stub(nick: unknown = null, put = 200) {
  const body = readFileSync(FIXTURE);
  const f = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('data.json')) return new Response(new Uint8Array(body));
    if (init?.method === 'PUT') return new Response('{}', { status: put });
    return nick ? new Response(JSON.stringify(nick)) : new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', f);
  return f;
}
const puts = (f: ReturnType<typeof stub>) => f.mock.calls.filter(([, i]) => i?.method === 'PUT').map(([, i]) => JSON.parse(String(i!.body)).ov);
const tbody = () => document.querySelector('#nfSeg')!.closest('.pan')!.querySelector('tbody')!;
const names = () => [...tbody().querySelectorAll('tr')].filter((r) => r.cells.length > 1).map((r) => r.cells[0]!.querySelector('b')!.textContent);

const open = async (f = stub()) => {
  await resetApp({ owner: true, hash: 'nicks-p5686' });
  useNickSave.setState({ msg: 'Правки сохраняются на сервере' });
  render(<App />);
  await screen.findByText('Сопоставление ников', { selector: 'h2' });
  return f;
};

describe('ники: игрок imafia ↔ fiim и emotion', () => {
  it('плитки, фильтр «Проверить», «Все», поиск с задержкой', async () => {
    await open();
    const ctx = useData.getState().ctx!;
    const rows = linkRows(ctx);
    expect(document.querySelectorAll('.kpis .kpi')).toHaveLength(4);
    expect(document.querySelector('.kpis .kpi .v')!.textContent).toBe(String(rows.length));
    expect(names()).toEqual(linkFilter(rows, 'check', '').map((r) => r.n));
    await userEvent.click(within(document.querySelector<HTMLElement>('#nfSeg')!).getByText('Все'));
    expect(useSettings.getState().S.nf).toBe('all');
    expect(names()).toHaveLength(rows.length);
    // Два ввода подряд без пауз (не userEvent.type): на медленном CI между буквами проходило больше 250 мс задержки.
    const search = screen.getByRole('searchbox', { name: 'Поиск ника' });
    fireEvent.change(search, { target: { value: 'к' } });
    fireEvent.change(search, { target: { value: 'ка' } });
    expect(useSettings.getState().S.nq).toBe('');
    await waitFor(() => expect(useSettings.getState().S.nq).toBe('ка'));
    expect(names()).toEqual(linkFilter(rows, 'all', 'ка').map((r) => r.n));
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Поиск ника' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Поиск ника' }), 'zzzzzz');
    await waitFor(() => expect(tbody()).toHaveTextContent('Ничего не найдено'));
  });

  it('fiim: «Изменить» → выбор ника → OV, PUT, «Сохранено»; кэши выборок пересчитываются; «Сбросить»', async () => {
    const f = await open();
    const ctx0 = useData.getState().ctx!;
    const D = ctx0.D;
    // ник fiim без связи и игрок imafia, к которому его привяжем
    const n = D.FN.find((x) => mapNick(ctx0, x) == null)!;
    const row = linkRows(ctx0).find((r) => r.u === 5686)!;
    act(() => useSettings.getState().set({ nf: 'all', nq: 'KHARKIV' }));
    await waitFor(() => expect(names()).toEqual(['KHARKIV']));
    const before = roster(ctx0).list.find(([k]) => k === 5686)![1];
    const A0 = selectGames(D, makeKey(ctx0), { src: 'all', per: 'all' }, 5686);
    const v0 = useData.getState().OVV;

    await userEvent.click(screen.getByRole('button', { name: 'Изменить — Ник в fiim: KHARKIV' }));
    expect(useSettings.getState().S.ne).toBe('f:5686');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ник в fiim: KHARKIV' }), n);
    const OV = useData.getState().OV;
    expect(OV[n]).toBe(5686);
    for (const l of row.f.linked) expect(Object.hasOwn(OV, l.key)).toBe(true); // прежняя связь снята
    expect(useData.getState().OVV).toBe(v0 + 1);
    expect(useSettings.getState().S.ne).toBeNull();
    await waitFor(() => expect(screen.getByText('Сохранено')).toBeInTheDocument());
    expect(puts(f).at(-1)[n]).toBe(5686);
    const ctx1 = useData.getState().ctx!;
    expect(ctx1).not.toBe(ctx0);
    expect(selectGames(D, makeKey(ctx1), { src: 'all', per: 'all' }, 5686)).not.toBe(A0);
    expect(roster(ctx1).list.find(([k]) => k === 5686)![1]).not.toBe(before);
    expect(within(tbody().rows[0]!.cells[1]!).getByText('задано вручную')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Сбросить — Ник в fiim: KHARKIV' }));
    expect(useData.getState().OV).not.toHaveProperty(n);
    expect(useData.getState().OV).toEqual(ctx0.OV);
  });

  it('emotion: предложение похожего ника, «Подтвердить», выбор вручную; гость остаётся гостем', async () => {
    const D = fixture();
    const emo = (id: number) => -(1_000_000 + id);
    const seats = Array.from({ length: 10 }, (_, i): RawSeat => [emo(95 + i), i === 0 ? 4 : 1, null, 0, 0, null]);
    const data = {
      ...D,
      EP: { 95: 'kharkiv', 96: 'Гостьовий', ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [97 + i, 'Чужий ' + i])) },
      EM: {},
      ES: { 95: [1, '2026-12-08', '2026-12-08'] },
      G: [...D.G, ['e1', 'e', 'c', '1', '2026-12-08', 2, seats, 0]],
    };
    const f = vi.fn(async (url: string | URL, init?: RequestInit) => {
      if (String(url).endsWith('data.json')) return new Response(JSON.stringify(data));
      if (init?.method === 'PUT') return new Response('{}');
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', f);
    await open(f as unknown as ReturnType<typeof stub>);
    act(() => useSettings.getState().set({ nf: 'check', nq: 'KHARKIV' }));
    await waitFor(() => expect(names()).toEqual(['KHARKIV']));
    const cell = tbody().rows[0]!.cells[2]!;
    expect(cell).toHaveTextContent('kharkiv');
    expect(cell).toHaveTextContent('вероятно, проверь');
    // предложение на статистику не влияет
    expect(makeKey(useData.getState().ctx!)(emo(95))).toBe('e:95');
    await userEvent.click(within(cell).getByRole('button', { name: 'Подтвердить: kharkiv → KHARKIV' }));
    expect(useData.getState().OV['e:95']).toBe(5686);
    await waitFor(() => expect(puts(f as unknown as ReturnType<typeof stub>).at(-1)['e:95']).toBe(5686));
    expect(makeKey(useData.getState().ctx!)(emo(95))).toBe(5686);
    expect(makeKey(useData.getState().ctx!)(emo(96))).toBe('e:96');
    // вручную — другой игрок emotion: прежняя связь снимается
    act(() => useSettings.getState().set({ nf: 'all' }));
    await userEvent.click(screen.getByRole('button', { name: 'Изменить — Ник в emotion: KHARKIV' }));
    const sel = screen.getByRole('combobox', { name: 'Ник в emotion: KHARKIV' });
    expect(within(sel).getByRole('group', { name: 'Похожие' })).toHaveTextContent('kharkiv (1)');
    await userEvent.selectOptions(sel, 'e:96');
    expect(useData.getState().OV).toMatchObject({ 'e:96': 5686 });
    expect(useData.getState().OV).not.toHaveProperty('e:95');
  });

  it('украинский', async () => {
    await open();
    await act(() => setLang('uk'));
    expect(screen.getByText('Зіставлення ніків', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText('Правки зберігаються на сервері')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Нік у fiim' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Нік в emotion' })).toBeInTheDocument();
  });
});

describe('гонка: /api/nickmap ответил раньше загрузки приватного модуля', () => {
  it('сервер пуст, локальные правки есть → записываются при загрузке модуля', async () => {
    await resetApp({ owner: true });
    delete privateHooks.saveOV;
    useData.setState({ OV: { Notsure: 5686 } });
    const f = stub({ storage: 'kv' });
    await boot();
    expect(useData.getState().pushOV).toBe(true);
    expect(puts(f)).toHaveLength(0);
    const { initPrivate } = await import('../index');
    initPrivate();
    expect(useData.getState().pushOV).toBe(false);
    await waitFor(() => expect(puts(f)).toHaveLength(1));
    expect(puts(f)[0]).toMatchObject({ Notsure: 5686 });
  });

  it('модуль уже загружен → запись сразу, без флага', async () => {
    await resetApp({ owner: true });
    const { initPrivate } = await import('../index');
    initPrivate();
    useData.setState({ OV: { Notsure: 5686 } });
    const f = stub({ storage: 'kv' });
    await boot();
    expect(useData.getState().pushOV).toBe(false);
    await waitFor(() => expect(puts(f)).toHaveLength(1));
  });

  it('посетитель: ничего не пишется', async () => {
    await resetApp({ owner: false });
    delete privateHooks.saveOV;
    useData.setState({ OV: { Notsure: 5686 } });
    const f = stub({ storage: 'kv' });
    await boot();
    expect(useData.getState().pushOV).toBe(false);
    expect(puts(f)).toHaveLength(0);
  });
});
