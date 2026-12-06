// Хук useCalc: прежний результат виден, пока считается новый; ответ на устаревший запрос отбрасывается.
// Индикатор Busy: data-busy сразу, «Считаю…» — только после 150 мс.
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Busy } from '../../components/Busy';
import type { NickCtx, RawData } from '../types';
import type { Calc } from './client';
import { useCalc } from './useCalc';

const ctx: NickCtx = { D: {} as RawData, OV: {}, v: 1 };

/** Calc, ответы которого выдаются вручную. */
function manual() {
  const pend: { q: number; ok: (r: string) => void }[] = [];
  const calc: Calc<number, string> = {
    inWorker: true,
    run: (_c, q) => new Promise((ok) => pend.push({ q, ok: ok as (r: string) => void })),
  };
  return { calc, pend };
}

describe('useCalc', () => {
  it('прежний результат, пока считается новый; устаревший ответ отброшен', async () => {
    const { calc, pend } = manual();
    const { result, rerender } = renderHook(({ q }) => useCalc(calc, ctx, q, String(q)), { initialProps: { q: 1 as number | null } });
    expect(result.current).toEqual({ r: null, q: null, busy: true });
    await act(async () => pend[0]!.ok('r1'));
    expect(result.current).toEqual({ r: 'r1', q: 1, busy: false });

    rerender({ q: 2 });
    rerender({ q: 3 });
    expect(result.current).toEqual({ r: 'r1', q: 1, busy: true });
    await act(async () => pend[1]!.ok('r2')); // ответ на 2 пришёл после смены на 3 — не нужен
    expect(result.current).toEqual({ r: 'r1', q: 1, busy: true });
    await act(async () => pend[2]!.ok('r3'));
    expect(result.current).toEqual({ r: 'r3', q: 3, busy: false });

    rerender({ q: null }); // нечего считать — пусто и без расчёта
    expect(result.current).toEqual({ r: null, q: null, busy: false });
    expect(pend).toHaveLength(3);
  });
});

describe('Busy', () => {
  afterEach(() => vi.useRealTimers());
  it('data-busy сразу, «Считаю…» через 150 мс, после расчёта — ничего', () => {
    vi.useFakeTimers();
    const { rerender, container } = render(<Busy on />);
    const el = container.querySelector('[data-busy]')!;
    expect(el).toBeTruthy();
    expect(el).not.toBeVisible();
    act(() => void vi.advanceTimersByTime(149));
    expect(screen.queryByText('Считаю…')).toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByText('Считаю…')).toBeVisible();
    rerender(<Busy on={false} />);
    expect(container.querySelector('[data-busy]')).toBeNull();
  });
});
