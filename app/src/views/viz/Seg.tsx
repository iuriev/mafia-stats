// Переключатель .seg раздела «Визуализации» (id как в старом коде: #vzSeg, #vrSeg, #vmSeg, #vwSeg, #vnSeg).
import type { ReactNode } from 'react';

export function Seg<V extends string | number>({ id, items, value, onPick }: { id: string; items: [V, ReactNode][]; value: V; onPick: (v: V) => void }) {
  return (
    <div className="seg" id={id}>
      {items.map(([v, label]) => (
        <button key={String(v)} type="button" data-v={v} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}
