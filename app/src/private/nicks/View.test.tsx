// «Ники»: плитки, фильтр, поиск (с задержкой), сортировка, «Изменить» → select → OV, «Сбросить», «Подтвердить»,
// статус сохранения, сброс кэшей выборок после правки; гонка /api/nickmap и загрузки приватного модуля.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { makeKey, roster } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { boot, useData } from '../../stores/data';
import { useSettings } from '../../stores/settings';
import { resetApp } from '../../test/app';
import { FIXTURE, fixture, hasGolden } from '../../test/golden';
import { privateHooks } from '../../views/registry';
import { nickFilter, nickRows } from '../lib/nickTable';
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
const names = () => [...tbody().querySelectorAll('tr')].map((r) => r.cells[0]!.textContent);

const open = async (f = stub()) => {
  await resetApp({ owner: true, hash: 'nicks-p5686' });
  useNickSave.setState({ msg: 'Правки сохраняются на сервере' });
  render(<App />);
  await screen.findByText('Сопоставление ников', { selector: 'h2' });
  return f;
};

describe.skipIf(!hasGolden('nickTable'))('ники', () => {
  it('плитки, фильтр «Проверить», «Все», поиск, сортировка', async () => {
    await open();
    const D = fixture(),
      ctx = useData.getState().ctx!;
    const rows = nickRows(ctx);
    expect(document.querySelectorAll('.kpis .kpi')).toHaveLength(4);
    expect(document.querySelector('.kpis .kpi .v')!.textContent).toBe(String(rows.filter((r) => r.u != null).length));
    expect(names()).toEqual(nickFilter(ctx, rows, 'check', '').map((r) => r.n));
    await userEvent.click(within(document.querySelector<HTMLElement>('#nfSeg')!).getByText('Все'));
    expect(useSettings.getState().S.nf).toBe('all');
    expect(names()).toHaveLength(D.FN.length);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Поиск ника' }), 'ка');
    expect(useSettings.getState().S.nq).toBe('');
    await waitFor(() => expect(useSettings.getState().S.nq).toBe('ка'));
    expect(names()).toEqual(nickFilter(ctx, rows, 'all', 'ка').map((r) => r.n));
    await userEvent.click(screen.getByRole('columnheader', { name: 'Ник на fiim' }));
    expect(useSettings.getState().S).toMatchObject({ nsk: 'n', nsd: 1 });
    expect(screen.getByRole('columnheader', { name: /Ник на fiim/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(names()).toEqual(nickFilter(ctx, rows, 'all', 'ка', 'n', 1).map((r) => r.n));
    await userEvent.click(screen.getByRole('columnheader', { name: /Ник на fiim/ }));
    expect(useSettings.getState().S.nsd).toBe(-1);
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Поиск ника' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Поиск ника' }), 'zzzzzz');
    await waitFor(() => expect(tbody()).toHaveTextContent('Ничего не найдено'));
  });

  it('«Изменить» → select → OV, PUT, «Сохранено»; кэши выборок пересчитываются; «Сбросить»', async () => {
    const f = await open();
    const ctx0 = useData.getState().ctx!;
    const n = nickRows(ctx0).find((r) => r.u == null && !(r.n in ctx0.OV))!.n;
    act(() => useSettings.getState().set({ nf: 'none', nq: n }));
    await waitFor(() => expect(names()).toEqual([n]));
    const A0 = selectGames(ctx0.D, makeKey(ctx0), { src: 'all', per: 'all' }, 5686);
    const before = roster(ctx0).list.find(([k]) => k === 5686)![1];
    const v0 = useData.getState().OVV;

    await userEvent.click(within(tbody().rows[0]!).getByRole('button', { name: 'Изменить' }));
    const sel = within(tbody().rows[0]!).getByRole('combobox', { name: `Аккаунт imafia для ${n}` });
    await userEvent.selectOptions(sel, 'KHARKIV');
    expect(useData.getState().OV[n]).toBe(5686);
    expect(useData.getState().OVV).toBe(v0 + 1);
    expect(JSON.parse(localStorage.getItem('mafOV')!)[n]).toBe(5686);
    expect(useSettings.getState().S.ne).toBeNull();
    await waitFor(() => expect(screen.getByText('Сохранено')).toBeInTheDocument());
    expect(puts(f).at(-1)[n]).toBe(5686);
    // новая версия правок → новые выборки и ростер во всех разделах
    const ctx1 = useData.getState().ctx!;
    expect(ctx1).not.toBe(ctx0);
    expect(selectGames(ctx1.D, makeKey(ctx1), { src: 'all', per: 'all' }, 5686)).not.toBe(A0);
    expect(roster(ctx1).list.find(([k]) => k === 5686)![1]).toBeGreaterThan(before);

    // ник ушёл из «Не связанных»; в «Все» у него «задано вручную» и «Сбросить»
    act(() => useSettings.getState().set({ nf: 'all' }));
    const row = await waitFor(() => [...tbody().rows].find((r) => r.cells[0]!.textContent === n)!);
    expect(row).toHaveTextContent('задано вручную');
    await userEvent.click(within(row).getByRole('button', { name: 'Сбросить' }));
    expect(useData.getState().OV).not.toHaveProperty(n);
    expect(puts(f)).toHaveLength(2);
  });

  it('«Подтвердить» вероятную связь; ошибка сервера — правка остаётся в браузере', async () => {
    await open(stub(null, 500));
    useSettings.getState().set({ nf: 'all' });
    const ctx = useData.getState().ctx!;
    const r = nickRows(ctx).find((x) => x.m === 'likely' && x.u != null && !(x.n in ctx.OV))!;
    expect(r).toBeTruthy();
    useSettings.getState().set({ nq: r.n });
    const row = await waitFor(() => [...tbody().rows].find((x) => x.cells[0]!.textContent === r.n)!);
    expect(row).toHaveTextContent('вероятно, проверь');
    await userEvent.click(within(row).getByRole('button', { name: 'Подтвердить' }));
    expect(useData.getState().OV[r.n]).toBe(r.u);
    await waitFor(() => expect(screen.getByText('Не удалось сохранить на сервере, правка осталась в браузере')).toBeInTheDocument());
    const row2 = [...tbody().rows].find((x) => x.cells[0]!.textContent === r.n)!;
    expect(row2).toHaveTextContent('задано вручную');
  });

  it('украинский', async () => {
    await open();
    await act(() => setLang('uk'));
    expect(screen.getByText('Зіставлення ніків', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText('Правки зберігаються на сервері')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Нік на fiim/ })).toBeInTheDocument();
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
