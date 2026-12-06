// «Соперники»: список «Вместе и против» и таблица как в эталоне; сортировки, поиск, раскрытие, минимум игр.
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { golden, hasGolden } from '../../test/golden';

afterEach(() => vi.unstubAllGlobals());

type Row = { k: number | string; name: string; n: number; sw: number; sn: number; swp: number; owp: number };
const gold = (me: number | string, rmin: number) =>
  golden<{ src: string; per: string; me: number | string; rmin: number }, { players: number; L: Row[] }>('rivals').find(
    (c) => c.input.src === 'all' && c.input.per === 'all' && c.input.me === me && c.input.rmin === rmin,
  )!.output;
const tableNames = () =>
  [...document.querySelectorAll<HTMLTableRowElement>('#pt tbody tr')]
    .filter((r) => (r as HTMLElement).style.display !== 'none')
    .map((r) => r.cells[0]!.textContent);
const flyNames = () => [...document.querySelectorAll('#bfl > [data-nm]')].map((r) => r.querySelector('button > span')!.firstChild!.textContent);

describe.skipIf(!hasGolden('rivals'))('соперники', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('владелец: число игроков, порядок таблицы и списка как в эталоне', async () => {
    history.replaceState(null, '', '/#rivals-p5686');
    render(<App />);
    expect(await screen.findByText('Вместе и против', { selector: 'h2' })).toBeInTheDocument();
    const g = gold(5686, 5);
    expect(screen.getByText(new RegExp(`^${g.L.length} игрок(а|ов)? из ${g.players}$`))).toBeInTheDocument();
    expect(tableNames().map((s) => s!.replace(/ fiim$/, ''))).toEqual(g.L.map((o) => o.name));
    expect(flyNames()).toEqual(g.L.map((o) => o.name));
    expect(document.querySelectorAll('#bfl > [data-lim]')).toHaveLength(g.L.length - 20);
    expect(screen.getByRole('button', { name: `Показать все (${g.L.length})` })).toBeInTheDocument();
    const first = g.L[0]!;
    const row = document.querySelector<HTMLTableRowElement>('#pt tbody tr')!;
    expect(row.cells[2]).toHaveTextContent(`${Math.round((first.sw * 100) / first.sn)}% ${first.sw}/${first.sn}`);
  });

  it('сортировка таблицы по заголовку и списка по кнопкам', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#rivals-p5686');
    render(<App />);
    await screen.findByText('Вместе и против', { selector: 'h2' });
    const g = gold(5686, 5);
    await user.click(screen.getByText('Игрок', { selector: 'th' }));
    expect(useSettings.getState().S).toMatchObject({ sort: 'name', dir: 1 });
    const byName = [...g.L].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || b.n - a.n).map((o) => o.name);
    expect(tableNames().map((s) => s!.replace(/ fiim$/, ''))).toEqual(byName);
    expect(screen.getByText('Игрок ↑', { selector: 'th' })).toBeInTheDocument();
    await user.click(screen.getByText('Игрок ↑', { selector: 'th' }));
    expect(useSettings.getState().S.dir).toBe(-1);

    await user.click(screen.getByRole('button', { name: 'Лучше вместе' }));
    expect(useSettings.getState().S.rsort).toBe('s');
    const best = [...g.L].sort((a, b) => b.swp - a.swp || b.n - a.n)[0]!;
    expect(flyNames()[0]).toBe(best.name);
  });

  it('раскрытие строки, поиск, «Показать все», минимум игр', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#rivals-p5686');
    render(<App />);
    await screen.findByText('Вместе и против', { selector: 'h2' });
    const g = gold(5686, 5);
    const r0 = document.querySelector('#bfl > [data-nm]')!;
    const btn = within(r0 as HTMLElement).getByRole('button');
    const det = r0.lastElementChild as HTMLElement; // подробности под строкой
    expect(det).not.toBeVisible();
    await user.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(within(det).getByText(`${g.L[0]!.sw} побед из ${g.L[0]!.sn}`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: `Показать все (${g.L.length})` }));
    expect(document.getElementById('bfl')).toHaveAttribute('data-all');
    expect(screen.getByRole('button', { name: 'Свернуть' })).toBeInTheDocument();

    const q = g.L[1]!.name.slice(0, 4).toLowerCase();
    const n = g.L.filter((o) => o.name.toLowerCase().includes(q)).length;
    await user.type(document.getElementById('rq')!, q);
    expect(document.getElementById('rvN')).toHaveTextContent(`Найдено: ${n}`);
    expect(document.querySelectorAll('#bfl > [data-nm]:not([data-nohit])')).toHaveLength(n);
    expect(document.getElementById('rvAll')).not.toBeVisible();
    await user.clear(document.getElementById('rq')!);
    await user.type(document.getElementById('rq')!, 'zzzzzz');
    expect(document.getElementById('rvN')).toHaveTextContent('Никого не нашлось');

    await user.type(document.getElementById('q')!, q);
    expect(tableNames()).toHaveLength(g.L.filter((o) => (o.name + (typeof o.k === 'string' ? ' fiim' : '')).toLowerCase().includes(q)).length);

    fireEvent.change(document.getElementById('rmin')!, { target: { value: '1' } });
    expect(useSettings.getState().S.rmin).toBe(1);
    const g1 = gold(5686, 1);
    expect(screen.getByText(new RegExp(`^${g1.L.length} игрок(а|ов)? из ${g1.players}$`))).toBeInTheDocument();
  });

  it('игрок только с fiim', async () => {
    history.replaceState(null, '', '/#rivals-f88');
    render(<App />);
    await screen.findByText('Вместе и против', { selector: 'h2' });
    const g = gold('f:Notsure', 5);
    expect(screen.getByText(new RegExp(`^${g.L.length} игрок(а|ов)? из ${g.players}$`))).toBeInTheDocument();
    expect(flyNames()).toEqual(g.L.map((o) => o.name));
  });

  it('мобильный: оглавление, таблица свёрнута, прокрутка по столбцам', async () => {
    await resetApp({ mobile: true, hash: 'rivals-p5686' });
    stubFetch();
    render(<App />);
    await screen.findByText('Вместе и против', { selector: 'h2' });
    expect([...document.querySelectorAll('.toc button')].map((b) => b.textContent)).toEqual(['Вместе и против', 'Все цифры таблицей']);
    expect(document.getElementById('pt')).toHaveClass('tclip');
    const w = document.getElementById('pt')!.closest('.scroll') as HTMLElement;
    expect(w.style.scrollSnapType).toBe('x mandatory');
    expect((document.querySelectorAll('#pt tr[data-grp] th')[1] as HTMLElement).style.scrollSnapAlign).toBe('start');
    await userEvent.setup().type(document.getElementById('q')!, 'a');
    expect(document.getElementById('pt')).not.toHaveClass('tclip');
  });
});
