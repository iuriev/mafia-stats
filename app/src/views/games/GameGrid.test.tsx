// Сетка карточек: до порога — все карточки, выше — только ряды у окна (jsdom без размеров: 1 колонка,
// оценка высоты ряда, окно 768 px, высота документа подставлена), aria-setsize/posinset, прокрутка к дальней игре
// через window.scrollTo. Прокрутку окна и появление дальних рядов проверяет e2e (e2e/games.spec.ts) — jsdom не считает раскладку.
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';
import type { Game } from '../../lib/types';
import { colsFor, GameGrid, VIRT_MIN } from './GameGrid';

const games = (n: number): Game[] =>
  Array.from({ length: n }, (_, i) => ({
    id: 'x' + i,
    src: 'i',
    kind: 'c',
    no: String(n - i),
    date: '2026-01-01',
    win: 1,
    seats: Array.from({ length: 10 }, (_, s) => ({ k: s + 1, r: 1, pts: null, ex: 0, fk: 0, bm: null })),
  }));
const D = { PL: {} };
const cards = () => [...document.querySelectorAll('article')];
const setScrollY = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  Object.defineProperty(window, 'pageYOffset', { value: y, configurable: true });
};

// jsdom: высота документа 0 — виртуализатор упёрся бы в максимум прокрутки 0.
beforeEach(() => {
  Object.defineProperty(document.documentElement, 'scrollHeight', { get: () => 700 * 378, configurable: true });
});
afterEach(() => {
  delete (document.documentElement as unknown as Record<string, unknown>).scrollHeight;
  setScrollY(0);
  vi.restoreAllMocks();
});

describe('GameGrid', () => {
  it('колонки как у repeat(auto-fill,minmax(290px,1fr)) с gap 14px', () => {
    expect(colsFor(0)).toBe(1);
    expect(colsFor(593)).toBe(1);
    expect(colsFor(594)).toBe(2);
    expect(colsFor(1200)).toBe(3);
  });

  it(`до ${VIRT_MIN} карточек — все в DOM`, () => {
    render(<GameGrid games={games(VIRT_MIN)} me={1} D={D} focus={null} />);
    expect(cards()).toHaveLength(VIRT_MIN);
    expect(document.querySelector('[role="feed"]')).not.toBeNull();
    expect(cards()[VIRT_MIN - 1]).toHaveAttribute('aria-posinset', String(VIRT_MIN));
    expect(cards()[0]).toHaveAttribute('aria-setsize', String(VIRT_MIN));
  });

  it('больше порога — только видимые ряды, aria-setsize — все', () => {
    render(<GameGrid games={games(600)} me={1} D={D} focus={null} />);
    const n = cards().length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(20);
    expect(cards()[0]).toHaveAttribute('aria-posinset', '1');
    expect(cards()[0]).toHaveAttribute('aria-setsize', '600');
    // высота контейнера — все 600 рядов по оценке: полоса прокрутки страницы как у полного списка
    expect(parseFloat((document.querySelector('[role="feed"]') as HTMLElement).style.height)).toBeGreaterThan(600 * 300);
  });

  it('переход к дальней игре прокручивает окно к её ряду', async () => {
    const spy = vi.spyOn(window, 'scrollTo');
    const L = games(600);
    const { rerender } = render(<GameGrid games={L} me={1} D={D} focus={null} />);
    rerender(<GameGrid games={L} me={1} D={D} focus="x500" />);
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    const top = (spy.mock.calls.at(-1)![0] as ScrollToOptions).top!;
    // ряд 500 при оценке 378 px, по центру окна 768 px
    expect(top).toBeGreaterThan(499 * 378 - 768);
    expect(top).toBeLessThan(501 * 378);
  });

  it('до порога: переход к игре — scrollIntoView и обводка', async () => {
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(<GameGrid games={games(100)} me={1} D={D} focus="x90" />);
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith({ block: 'center' }));
    expect(spy.mock.contexts.at(-1)).toBe(document.getElementById('g-x90'));
    expect(document.getElementById('g-x90')!.style.outline).toContain('3px solid');
    expect(document.getElementById('g-x89')!.style.outline).toBe('');
  });
});
