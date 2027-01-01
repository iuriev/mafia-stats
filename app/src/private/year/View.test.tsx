// «Как прошёл год»: экран на фикстуре — блоки, выбор года в адресе, переход к игре, украинский, посетитель.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { useSettings } from '../../stores/settings';
import { resetVideos } from '../../stores/videos';
import { resetApp } from '../../test/app';
import { ctxOf, fixture, hasGolden } from '../../test/golden';
import { stubFetchVideos } from '../../test/videos';
import { yearStats } from '../lib/year';

afterEach(() => vi.unstubAllGlobals());

const open = async (hash = 'year.2026-p5686', owner = true) => {
  await resetApp({ owner, hash });
  resetVideos();
  stubFetchVideos(fixture());
  render(<App />);
};
const block = async (h: string) => (await screen.findByText(h, { selector: 'h2' })).parentElement!;

describe.skipIf(!hasGolden('videos'))('как прошёл год', () => {
  it('клеток столько, сколько игр; итоги и блоки на месте', async () => {
    await open();
    const Y = yearStats(ctxOf(fixture()), 'if', 5686, '2026')!;
    const tape = await block('Весь год по играм');
    expect(tape.querySelectorAll('button[data-res]')).toHaveLength(Y.n);
    expect(tape.querySelectorAll('button[data-res="1"]')).toHaveLength(Y.w);
    expect(within(await block('Пики года')).getByText(/побед(а|ы)? подряд/)).toBeInTheDocument();
    expect((await block('Победы на каждой роли')).querySelectorAll('[data-role]')).toHaveLength(4);
    expect(within(await block('Люди года')).getByText('Человек года')).toBeInTheDocument();
    const air = await block('В эфире');
    await waitFor(() => expect(within(air).getByText('длились речи')).toBeInTheDocument());
    expect(screen.getByText(/итоги года, фильтр периода здесь не действует/)).toBeInTheDocument();
  });

  it('год переключается и остаётся в адресе; за год без видео блока «В эфире» нет', async () => {
    await open();
    await block('В эфире');
    await userEvent.click(screen.getByRole('button', { name: '2025' }));
    await waitFor(() => expect(location.hash).toBe('#year.2025-p5686'));
    expect(screen.getByRole('button', { name: '2025' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('В эфире', { selector: 'h2' })).toBeNull();
  });

  it('клетка открывает игру, даже если фильтр «Период» прятал этот год', async () => {
    await open();
    await block('Весь год по играм');
    act(() => useSettings.getState().set({ per: '2024' }));
    await userEvent.click(document.querySelector<HTMLElement>('button[data-res]')!);
    await waitFor(() => expect(location.hash).toBe('#games-p5686'));
    expect(useSettings.getState().S.per).toBe('all');
  });

  it('украинский: без русских букв', async () => {
    await open();
    await block('Весь год по играм');
    await act(() => setLang('uk'));
    const h = await screen.findByText('Увесь рік по іграх', { selector: 'h2' });
    const view = h.closest('#view')!.cloneNode(true) as HTMLElement;
    for (const e of view.querySelectorAll('[data-notr]')) e.remove();
    expect(view.textContent).not.toMatch(/[ыэёъЫЭЁЪ]/);
    await act(() => setLang('ru'));
  });

  it('посетителю раздел не открывается', async () => {
    await open('year.2026-p5686', false);
    await waitFor(() => expect(location.hash).toBe('#overview-p5686'));
    expect(screen.queryByText('Весь год по играм')).toBeNull();
  });
});
