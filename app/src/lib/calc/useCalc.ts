// Хук расчёта в воркере: key описывает запрос q (вместе с ctx). Пока считается новый результат, отдаётся прежний
// (страница не прыгает) и busy = true; ответ на устаревший запрос (сменились игрок, фильтр, список) отбрасывается.
import { useEffect, useState } from 'react';
import type { NickCtx } from '../types';
import type { Calc } from './client';

export interface CalcState<Q, R> {
  /** Последний полученный результат (может относиться к прежнему запросу — тогда busy). */
  r: R | null;
  /** Запрос, к которому относится r. */
  q: Q | null;
  busy: boolean;
}

export function useCalc<Q, R>(calc: Calc<Q, R>, ctx: NickCtx | null, q: Q | null, key: string): CalcState<Q, R> {
  const [st, setSt] = useState<{ ctx: NickCtx; key: string; r: R | null; q: Q } | null>(null);
  const on = ctx != null && q != null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: q описан ключом key — перезапуск по key, а не по ссылке на q
  useEffect(() => {
    if (!ctx || q == null) return;
    let live = true;
    calc.run(ctx, q).then(
      (r) => {
        if (live && r !== undefined) setSt({ ctx, key, r, q });
      },
      (e: unknown) => {
        if (!live) return;
        console.error(e);
        setSt({ ctx, key, r: null, q });
      },
    );
    return () => {
      live = false;
    };
  }, [calc, ctx, key, on]);
  if (!on) return { r: null, q: null, busy: false };
  return { r: st?.r ?? null, q: st?.q ?? null, busy: !st || st.key !== key || st.ctx !== ctx };
}
