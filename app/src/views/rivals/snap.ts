// Мобильный: широкая таблица (#pt, #ct) прокручивается по столбцам со scroll-snap, первый столбец закреплён
// (как mobEnhance в старом коде). Цели — шапки групп (tr[data-grp]) или шапки столбцов, кроме первого.
import { useLayoutEffect } from 'react';

export function useSnapCols(id: string, on: boolean, deps: unknown[]): void {
  useLayoutEffect(() => {
    const t = document.getElementById(id);
    const w = t?.closest('.scroll') as HTMLElement | null | undefined;
    if (!t || !w) return;
    const grp = t.querySelector('thead tr[data-grp]');
    const tg = [...(grp ? grp.children : t.querySelectorAll('thead tr:last-child th'))].slice(1) as HTMLElement[];
    const first = t.querySelector('thead tr:last-child th') as HTMLElement | null;
    const set = (el: HTMLElement, k: string, v: string) => (on ? el.style.setProperty(k, v) : el.style.removeProperty(k));
    tg.forEach((th) => {
      set(th, 'scroll-snap-align', 'start');
      set(th, 'scroll-snap-stop', 'always');
    });
    set(w, 'scroll-padding-left', (first ? first.offsetWidth : 0) + 'px');
    set(w, 'scroll-snap-type', 'x mandatory');
    set(w, 'overscroll-behavior-x', 'contain');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, on, ...deps]);
}
