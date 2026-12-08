// «Карточка вечера»: последний вечер по умолчанию, места и факты, картинка ru/uk, ссылка /e/<дата>, соседние вечера.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { evPathHash } from '../../stores/route';
import { resetApp, stubFetch } from '../../test/app';
import { cardSrc, shareUrl, signed } from './View';

afterEach(() => vi.unstubAllGlobals());

describe('карточка вечера', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('без даты — последний вечер под своим адресом; места, MVP, факты', async () => {
    history.replaceState(null, '', '/#evening-p5686');
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Вечер 04.12.2026' });
    await waitFor(() => expect(location.hash).toBe('#evening.2026-12-04-p5686'));
    const rows = within(screen.getByRole('heading', { level: 2, name: 'Места вечера' }).closest('section, .pan')!).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(10);
    expect((rows[1] as HTMLTableRowElement).cells[0]!.textContent).toBe('1');
    expect(screen.getByRole('heading', { level: 2, name: 'Интересное за вечер' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /← 02\.12\.2026/ }).getAttribute('href')).toBe('#evening.2026-12-02-p5686');
    expect(screen.queryByRole('link', { name: /→/ })).toBeNull();
  });

  it('язык картинки, ссылка для Telegram в буфер, скачать', async () => {
    const user = userEvent.setup();
    const write = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    history.replaceState(null, '', '/#evening.2026-11-28-p5686');
    render(<App />);
    const img = await screen.findByRole('img', { name: 'Карточка вечера 28.11.2026' });
    expect(img.getAttribute('src')).toBe('/og/evening/2026-11-28-ru.png');
    await user.click(within(screen.getByRole('group', { name: 'Язык карточки' })).getByRole('button', { name: 'Укр' }));
    expect(img.getAttribute('src')).toBe('/og/evening/2026-11-28-uk.png');
    expect(screen.getByRole('link', { name: 'Скачать картинку' }).getAttribute('download')).toBe('evening-2026-11-28-uk.png');
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Скопировать ссылку' }));
    expect(write).toHaveBeenCalledWith(location.origin + '/e/2026-11-28/uk');
    await within(screen.getByRole('main')).findByRole('button', { name: 'Ссылка скопирована' });
  });

  it('буфер недоступен — «Не удалось скопировать»', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true });
    history.replaceState(null, '', '/#evening.2026-11-28-p5686');
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Вечер 28.11.2026' });
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Скопировать ссылку' }));
    await within(screen.getByRole('main')).findByRole('button', { name: 'Не удалось скопировать' });
  });

  it('фактов за вечер нет — блока «Интересное за вечер» нет; победы по ролям есть', async () => {
    history.replaceState(null, '', '/#evening.2026-11-22-p5686');
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Вечер 22.11.2026' });
    expect(screen.queryByRole('heading', { level: 2, name: 'Интересное за вечер' })).toBeNull();
    const roles = within(screen.getByRole('heading', { level: 2, name: 'Победы по ролям' }).closest('section, .pan')!);
    expect(roles.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Игрок', 'Мирный', 'Шериф', 'Мафия', 'Дон']);
  });

  it('два стола: голая дата — стол выбранного игрока, у каждого стола своя карточка и ссылка; переключатель столов', async () => {
    const user = userEvent.setup();
    const write = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    history.replaceState(null, '', '/#evening.2026-12-02-p5686');
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Вечер 02.12.2026' });
    // KHARKIV играл за вторым столом
    await waitFor(() => expect(location.hash).toBe('#evening.2026-12-02-2-p5686'));
    expect(screen.getByText(/^4 игры · 11 игроков/)).toBeTruthy();
    const img = screen.getByRole('img', { name: 'Карточка вечера 02.12.2026, стол 2' });
    expect(img.getAttribute('src')).toBe('/og/evening/2026-12-02-2-ru.png');
    const tables = within(screen.getByRole('navigation', { name: 'Столы вечера' }));
    expect(tables.getByRole('link', { name: 'Стол 2' }).getAttribute('aria-current')).toBe('page');
    expect(tables.getByRole('link', { name: 'Стол 1' }).getAttribute('href')).toBe('#evening.2026-12-02-1-p5686');
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Скопировать ссылку' }));
    expect(write).toHaveBeenCalledWith(location.origin + '/e/2026-12-02-2');
    // соседние вечера — по дате, стол выберется сам
    expect(screen.getByRole('link', { name: /← 28\.11\.2026/ }).getAttribute('href')).toBe('#evening.2026-11-28-p5686');
  });

  it('нет такого стола — сообщение', async () => {
    history.replaceState(null, '', '/#evening.2026-12-02-3-p5686');
    render(<App />);
    await screen.findByText('Вечера с такой датой нет.');
  });

  it('нет такого вечера — сообщение и ссылка на последний', async () => {
    history.replaceState(null, '', '/#evening.2020-01-01-p5686');
    render(<App />);
    await screen.findByText('Вечера с такой датой нет.');
    expect(screen.getByRole('link', { name: 'Последний вечер' }).getAttribute('href')).toBe('#evening.2026-12-04-p5686');
  });
});

describe('ссылки и форматы', () => {
  it('shareUrl, cardSrc, signed, evPathHash', () => {
    expect(shareUrl('https://x.dev', '2026-12-04', 'ru')).toBe('https://x.dev/e/2026-12-04');
    expect(shareUrl('https://x.dev', '2026-12-04', 'uk')).toBe('https://x.dev/e/2026-12-04/uk');
    expect(cardSrc('2026-12-04', 'uk')).toBe('/og/evening/2026-12-04-uk.png');
    expect([signed(0.4), signed(-0.3), signed(0)]).toEqual(['+0.4', '−0.3', '—']);
    expect(evPathHash('/e/2026-12-04')).toBe('evening.2026-12-04');
    expect(evPathHash('/e/2026-12-04/uk/')).toBe('evening.2026-12-04');
    expect(evPathHash('/e/2026-12-02-2/uk')).toBe('evening.2026-12-02-2');
    expect(evPathHash('/e/2026-12')).toBeNull();
    expect(evPathHash('/')).toBeNull();
  });
});
