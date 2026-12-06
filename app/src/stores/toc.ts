// Оглавление раздела «На странице:» как zustand-стор: панели (components/Panel.tsx) регистрируются
// при монтировании и снимаются при размонтировании. Раздел на экране всегда один, поэтому стор общий.
import { create } from 'zustand';

export interface TocEntry {
  id: string;
  /** Русский заголовок панели (ключ перевода). */
  title: string;
  el: HTMLElement;
}

interface TocStore {
  /** Панели в порядке документа. */
  items: TocEntry[];
  /** Добавить панель; возвращает функцию снятия. */
  add: (e: TocEntry) => () => void;
}

const byDocOrder = (a: TocEntry, b: TocEntry) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

export const useToc = create<TocStore>()((set) => ({
  items: [],
  add: (e) => {
    set((s) => ({ items: [...s.items.filter((x) => x.id !== e.id), e].sort(byDocOrder) }));
    // Снимается именно эта запись: поздняя уборка старой панели с тем же id не трогает новую.
    return () => set((s) => ({ items: s.items.filter((x) => x !== e) }));
  },
}));
