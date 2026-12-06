// «Обзор»: KPI и роли как в эталоне, вечера (свернуть/показать все), переход к карточке игры, игрок только с fiim, «Укр».
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { code } from '../../lib/players';
import type { PlayerKey } from '../../lib/types';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { fixture, golden, hasGolden } from '../../test/golden';

afterEach(() => vi.unstubAllGlobals());

type Out = {
  text: (string | number)[];
  roles: { pct: string; n: number; w: number; exS: string }[];
  evenings: [string, [string, number, boolean][]][];
  years: unknown[];
};
const gold = (me: PlayerKey) =>
  golden<{ src: string; per: string; me: PlayerKey }, Out>('overview').find((c) => c.input.src === 'all' && c.input.per === 'all' && c.input.me === me)!.output;
const kpis = () => [...document.querySelectorAll('.kpi .v')].map((e) => e.textContent);

describe.skipIf(!hasGolden('overview'))('обзор', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('владелец: KPI, роли, годы и вечера как в эталоне; «Показать все» и переход к игре', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#overview-p5686');
    render(<App />);
    await screen.findByText('Вечер за вечером', { selector: 'h2' });
    const g = gold(5686);
    expect(kpis()).toEqual(g.text.map(String));
    expect([...document.querySelectorAll('[data-rc]')].map((e) => e.children[1]!.textContent)).toEqual(g.roles.map((r) => r.pct));
    expect(document.querySelector('[data-rc="1"]')!.lastElementChild).toHaveTextContent(
      new RegExp(`^${g.roles[0]!.w} побед[аы]? из ${g.roles[0]!.n} · допы ${g.roles[0]!.exS.replace('.', '\\.')}$`),
    );
    expect(document.querySelectorAll('.pan tbody tr')).toHaveLength(g.years.length);
    expect(document.querySelectorAll('[data-day]')).toHaveLength(12);
    expect(document.querySelector('svg#cum')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Показать все ${g.evenings.length} вечеров` }));
    expect(document.querySelectorAll('[data-day]')).toHaveLength(g.evenings.length);
    expect(useSettings.getState().S.evAll).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Свернуть' }));
    expect(document.querySelectorAll('[data-day]')).toHaveLength(12);

    // первая игра последнего вечера → «Игры», карточка обведена
    const [id, role, won] = g.evenings[0]![1][0]!;
    const chip = document.querySelector(`button[data-g="${id}"]`)!;
    expect(chip).toHaveTextContent(['М', 'Ш', 'Ф', 'Д'][role - 1]!);
    expect(chip.classList.contains('w')).toBe(won);
    await user.click(chip);
    await waitFor(() => expect(location.hash).toBe('#games-p5686'));
    const card = await waitFor(() => {
      const el = document.getElementById('g-' + id);
      expect(el).not.toBeNull();
      return el!;
    });
    await waitFor(() => expect(card.style.outline).toContain('3px solid'));
  });

  it('«Игры за вечер»: шесть строк, вывод, украинский', async () => {
    history.replaceState(null, '', '/#overview-p5686');
    render(<App />);
    await screen.findByText('Игры за вечер', { selector: 'h2' });
    expect([...document.querySelectorAll('[data-ev]')].map((e) => e.getAttribute('data-ev'))).toEqual(['1', '2', '3', '4+', 'afterW', 'afterL']);
    expect(screen.getByText('после поражения')).toBeInTheDocument();
    expect(screen.queryByText('Заметной разницы нет.') ?? screen.getAllByText(/— заметно (сильнее|слабее):/)[0]).toBeInTheDocument();
    await act(() => setLang('uk'));
    expect(screen.getByText('Ігри за вечір', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText('після поразки')).toBeInTheDocument();
    await act(() => setLang('ru'));
  });

  it('«Рекорды и ачивки»: личные рекорды, 5 ачивок, дата открывает игру', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#overview-p5686');
    render(<App />);
    await screen.findByText('Рекорды и ачивки', { selector: 'h2' });
    expect(document.querySelectorAll('[data-ach]')).toHaveLength(5);
    const win = document.querySelector('[data-rec="winStreak"]')!;
    expect(win).toHaveTextContent(/\d+ игр/);
    await user.click(win.querySelector('button')!);
    await waitFor(() => expect(location.hash).toBe('#games-p5686'));
  });

  it('игрок только с fiim: свои цифры', async () => {
    const D = fixture();
    const k = golden<{ me: PlayerKey }>('overview').find((c) => typeof c.input.me === 'string')!.input.me;
    history.replaceState(null, '', '/#overview-' + code(D, k));
    render(<App />);
    await screen.findByText('Вечер за вечером', { selector: 'h2' });
    expect(kpis()).toEqual(gold(k).text.map(String));
  });

  it('украинский: заголовки, склонения', async () => {
    history.replaceState(null, '', '/#overview-p5686');
    render(<App />);
    await screen.findByText('Вечер за вечером', { selector: 'h2' });
    await act(() => setLang('uk'));
    expect(screen.getByText('Вечір за вечором', { selector: 'h2' })).toBeInTheDocument();
    const g = gold(5686);
    expect(screen.getByRole('button', { name: `Показати всі ${g.evenings.length} вечорів` })).toBeInTheDocument();
    expect(document.querySelector('[data-rc="1"]')!.lastElementChild).toHaveTextContent(
      new RegExp(`^${g.roles[0]!.w} перемог[аи]? (з|із) ${g.roles[0]!.n} · допи`),
    );
    await act(() => setLang('ru'));
  });
});

describe('обзор: пустая выборка', () => {
  it('нет игр — сообщение', async () => {
    await resetApp();
    stubFetch();
    useSettings.getState().set({ per: '1999' });
    history.replaceState(null, '', '/#overview-p5686');
    render(<App />);
    expect(await screen.findByText('Нет игр в выбранном периоде и источнике.')).toBeInTheDocument();
  });
});
