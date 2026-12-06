// Фраза перевода со вставками-узлами (имена жирным и т. п.): t(шаблон, {x: <b>…</b>}) → куски с узлами.
import type { TFunction } from 'i18next';
import { Fragment, isValidElement, type ReactNode } from 'react';

type Tr = TFunction;

/** Подставляет в перевод шаблона строки/числа как есть, а узлы React — на свои места. */
export function rich(t: Tr, tpl: string, vals: Record<string, ReactNode>): ReactNode {
  const nodes: ReactNode[] = [];
  const v: Record<string, string | number> = {};
  for (const [k, x] of Object.entries(vals)) {
    if (typeof x === 'string' || typeof x === 'number') v[k] = x;
    else if (x == null || typeof x === 'boolean') v[k] = '';
    else {
      v[k] = '\u0001' + nodes.length + '\u0001';
      nodes.push(x);
    }
  }
  return t(tpl, v)
    .split('\u0001')
    .map((s, i) => <Fragment key={i}>{i % 2 ? nodes[+s] : s}</Fragment>);
}

export const isNode = isValidElement;
