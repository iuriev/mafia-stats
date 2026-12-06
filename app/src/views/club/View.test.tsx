// «Игроки и рейтинг клуба»: итоги и таблица как в эталоне; профиль игрока, сортировка, поиск, минимум игр, мобильный.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { golden, hasGolden } from '../../test/golden';

afterEach(() => vi.unstubAllGlobals());

type Row = { k: number | string; name: string; n: number; w: number; fk: number };
type Out = { A: number; players: number; redW: number; shFK: number; kills: number; seatFK: number[]; L: Row[] };
const gold = (cmin: number) =>
  golden<{ src: string; per: string; cmin: number }, Out>('club').find((c) => c.input.src === 'all' && c.input.per === 'all' && c.input.cmin === cmin)!.output;
const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) + '%' : '—');
const names = () =>
  [...document.querySelectorAll<HTMLTableRowElement>('#ct tbody tr')]
    .filter((r) => (r as HTMLElement).style.display !== 'none')
    .map((r) => r.cells[0]!.textContent!.replace(/ fiim$/, ''));

describe.skipIf(!hasGolden('club'))('клуб', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('«Рекорды клуба»: метрики, держатель открывает профиль, дата — игру держателя', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#club-p5686');
    render(<App />);
    await screen.findByText('Рекорды клуба', { selector: 'h2' });
    const recs = [...document.querySelectorAll('[data-rec]')];
    expect(recs.map((e) => e.getAttribute('data-rec'))).toContain('winStreak');
    expect(screen.queryByText('(антирекорд)', { exact: false })).toBeNull();
    const win = document.querySelector('[data-rec="winStreak"]')!;
    const holder = win.querySelector('button')!;
    await user.click(holder);
    expect(useSettings.getState().S.cp).not.toBeNull();
    await user.click(win.querySelectorAll('button')[1]!);
    await waitFor(() => expect(location.hash).toMatch(/^#games-[pf]\d+$/));
  });

  it('итоги клуба, таблица и места как в эталоне', async () => {
    history.replaceState(null, '', '/#club-p5686');
    render(<App />);
    expect(await screen.findByText('Игроки клуба по ролям', { selector: 'h2' })).toBeInTheDocument();
    const g = gold(10);
    expect([...document.querySelectorAll('.kpi .v')].map((e) => e.textContent)).toEqual([
      String(g.A),
      pct(g.redW, g.A),
      expect.stringMatching(/%$/),
      pct(g.shFK, g.kills),
      String(g.players),
    ]);
    expect(names()).toEqual(g.L.map((o) => o.name));
    expect(screen.getByText(new RegExp(`^${g.L.length} игрок(а|ов)?$`))).toBeInTheDocument();
    const seat = [...document.querySelectorAll('#sec-seat .bar .v')].map((e) => e.textContent);
    expect(seat).toEqual(g.seatFK.map((n) => `${n} · ${pct(n, g.A)}`));
    expect(screen.getByRole('navigation', { name: 'Разделы страницы' })).toBeInTheDocument();
  });

  it('профиль игрока: открыть по строке и закрыть', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#club-p5686');
    render(<App />);
    await screen.findByText('Игроки клуба по ролям', { selector: 'h2' });
    await user.click(document.querySelector('#ct tr[data-cp="5686"]')!);
    expect(useSettings.getState().S.cp).toBe(5686);
    expect(document.querySelector('#ct tr[data-cp="5686"]')).toHaveClass('sel');
    expect(screen.getByText('256 игр · побед 44% · доп. баллов в среднем 0.14 · убит первым 25 раз (10%)')).toBeInTheDocument();
    expect(screen.getByText('28 игр доном · шериф первой ночью 5 раз (18%)')).toBeInTheDocument();
    expect(screen.getByText('Доном: кого убивает первым').parentElement!.querySelectorAll('.bar')).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(useSettings.getState().S.cp).toBeNull();
    expect(screen.queryByText('Доном: кого убивает первым')).toBeNull();
  });

  it('профиль игрока только с fiim', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#club-f88');
    render(<App />);
    await screen.findByText('Игроки клуба по ролям', { selector: 'h2' });
    await user.click(document.querySelector('#ct tr[data-cp="f:Notsure"]')!);
    expect(useSettings.getState().S.cp).toBe('f:Notsure');
    expect(screen.getByText('только fiim')).toBeInTheDocument();
    expect(screen.getByText('198 игр · побед 49% · доп. баллов в среднем 0.19 · убит первым 18 раз (9%)')).toBeInTheDocument();
  });

  it('сортировка, поиск, минимум игр', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#club-p5686');
    render(<App />);
    await screen.findByText('Игроки клуба по ролям', { selector: 'h2' });
    const g = gold(10);
    await user.click(screen.getByText('Убит первым', { selector: 'th' }));
    expect(useSettings.getState().S).toMatchObject({ cs: 'fk', cd: -1 });
    expect(names()).toEqual([...g.L].sort((a, b) => b.fk - a.fk || b.n - a.n).map((o) => o.name));
    expect(screen.getByText('Убит первым ↓', { selector: 'th' })).toBeInTheDocument();
    await user.click(screen.getByText('Убит первым ↓', { selector: 'th' }));
    expect(useSettings.getState().S.cd).toBe(1);

    await user.type(document.getElementById('cq')!, 'kh');
    expect(names()).toEqual(
      g.L.filter((o) => o.name.toLowerCase().includes('kh'))
        .sort((a, b) => a.fk - b.fk || b.n - a.n)
        .map((o) => o.name),
    );

    fireEvent.change(document.getElementById('cmin')!, { target: { value: '1' } });
    expect(useSettings.getState().S.cmin).toBe(1);
    expect(screen.getByText(new RegExp(`^${gold(1).L.length} игрок(а|ов)?$`))).toBeInTheDocument();
  });

  it('мобильный: оглавление вместо ссылок, таблица свёрнута', async () => {
    await resetApp({ mobile: true, hash: 'club-p5686' });
    stubFetch();
    render(<App />);
    await screen.findByText('Игроки клуба по ролям', { selector: 'h2' });
    expect([...document.querySelectorAll('.toc button')].map((b) => b.textContent)).toEqual(['Рекорды клуба', 'Игроки по ролям', 'Место первой жертвы']);
    expect(document.querySelector('[data-jump]')).toBeNull(); // ссылок-переходов нет, вместо них оглавление
    expect(document.getElementById('ct')).toHaveClass('tclip');
    expect(document.getElementById('ct')!.parentElement).toHaveClass('scroll', 'tbox');
    expect(screen.getByRole('button', { name: `Показать все (${gold(10).L.length})` }).parentElement).not.toHaveClass('tbox');
  });

  it('украинский', async () => {
    history.replaceState(null, '', '/#club-p5686');
    render(<App />);
    await screen.findByText('Игроки клуба по ролям', { selector: 'h2' });
    await act(() => setLang('uk'));
    await waitFor(() => expect(screen.getByText('Гравці клубу за ролями', { selector: 'h2' })).toBeInTheDocument());
    expect(screen.getByText('ігор у вибірці')).toBeInTheDocument();
    expect(screen.getByText(/^128 гравців$/)).toBeInTheDocument();
    await act(() => setLang('ru'));
  });
});
