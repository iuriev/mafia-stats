// «Первая ночь»: цифры как в эталоне, переключатель «Я дон / Я мафия или дон», игрок только с fiim, мобильный, «Укр».
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { golden, hasGolden } from '../../test/golden';

afterEach(() => vi.unstubAllGlobals());

type Out = { mine: number; sher: number; none: number; killed: number; red: number; vs: unknown[]; dk: unknown[]; dvr: unknown[] };
const gold = (me: number | string, fn: string) =>
  golden<{ src: string; per: string; me: number | string; fn: string }, Out>('firstNight').find(
    (c) => c.input.src === 'all' && c.input.per === 'all' && c.input.me === me && c.input.fn === fn,
  )!.output;
const barsOf = (title: string) => screen.getByText(title, { selector: 'h2' }).closest('.pan')!.querySelectorAll('.bars > .bar');

describe.skipIf(!hasGolden('firstNight'))('первая ночь', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('владелец: цифры и полосы как в эталоне, переключатель режима', async () => {
    history.replaceState(null, '', '/#first-night-p5686');
    render(<App />);
    expect(await screen.findByText('Кого мы убиваем первым, когда я дон', { selector: 'h2' })).toBeInTheDocument();
    const g = gold(5686, 'don');
    expect(screen.getByText(`${g.mine} игр · шериф убит первым ${g.sher} раз (18%) · без отстрела ${g.none}`)).toBeInTheDocument();
    expect(screen.getByText(/^Убит первым 25 раз из 180 игр за город \(14%\) · лучший ход: в среднем \d\.\d из 3$/)).toBeInTheDocument();
    expect(barsOf('Кого мы убиваем первым, когда я дон')).toHaveLength(Math.min(20, g.vs.length));
    expect(barsOf('Кто был доном, когда меня убили первым')).toHaveLength(Math.min(20, g.dk.length));
    expect(barsOf('Доны против меня: как часто начинали с меня')).toHaveLength(Math.min(30, g.dvr.length));

    await userEvent.setup().click(screen.getByRole('button', { name: 'Я мафия или дон' }));
    expect(useSettings.getState().S.fn).toBe('blk');
    expect(screen.getByText('Кого мы убиваем первым, когда я в мафии', { selector: 'h2' })).toBeInTheDocument();
    const b = gold(5686, 'blk');
    expect(screen.getByText(new RegExp(`^${b.mine} игр · шериф убит первым ${b.sher} раз`))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Я мафия или дон' })).toHaveClass('on');
  });

  it('игрок только с fiim', async () => {
    history.replaceState(null, '', '/#first-night-f88');
    render(<App />);
    await screen.findByText('Кого мы убиваем первым, когда я дон', { selector: 'h2' });
    const g = gold('f:Notsure', 'don');
    expect(screen.getByText(`${g.mine} игры · шериф убит первым ${g.sher} раз (7%) · без отстрела ${g.none}`)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^Убит первым ${g.killed} раз из ${g.red} игр за город`))).toBeInTheDocument();
  });

  it('мобильный: оглавление из трёх панелей, длинные полосы свёрнуты', async () => {
    await resetApp({ mobile: true, hash: 'first-night-p5686' });
    stubFetch();
    render(<App />);
    await screen.findByText('Кого мы убиваем первым, когда я дон', { selector: 'h2' });
    const toc = document.querySelector('.toc')!;
    expect([...toc.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Кого убиваем', 'Кто убивал меня', 'Доны против меня']);
    expect(document.querySelectorAll('.bars.clip').length).toBe(3);
    const more = screen.getAllByRole('button', { name: /^Показать все/ });
    await userEvent.setup().click(more[0]!);
    expect(document.querySelectorAll('.bars.clip').length).toBe(2);
  });

  it('украинский', async () => {
    history.replaceState(null, '', '/#first-night-p5686');
    render(<App />);
    await screen.findByText('Кого мы убиваем первым, когда я дон', { selector: 'h2' });
    await act(() => setLang('uk'));
    await waitFor(() => expect(screen.getByText('Кого ми вбиваємо першим, коли я дон', { selector: 'h2' })).toBeInTheDocument());
    expect(screen.getByText(/^28 ігор · шериф убитий першим 5 разів \(18%\) · без відстрілу 0$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Я мафія або дон' })).toBeInTheDocument();
    await act(() => setLang('ru'));
  });
});
