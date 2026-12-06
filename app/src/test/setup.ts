// Пояс как у эталонов (d90/d365 в data() считаются по локальному времени); ставится до любых расчётов дат.
process.env.TZ = 'Europe/Kyiv';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { loadUk } from '../i18n';
import { useHash } from '../stores/route';

// findBy*/waitFor ждут 1 с по умолчанию — на медленном CI с покрытием раздел не успевает отрисоваться.
configure({ asyncUtilTimeout: 10_000 });

// jsdom не умеет: matchMedia, ResizeObserver, scrollTo, scrollIntoView, <dialog>, clipboard.
let mobile = false;
const mqls = new Set<{ cb: Set<() => void> }>();
/** Переключить «мобильную» ширину в тестах. */
(globalThis as Record<string, unknown>).__setMobile = (v: boolean) => {
  mobile = v;
  mqls.forEach((m) => m.cb.forEach((f) => f()));
};
window.matchMedia = ((q: string) => {
  const m = { cb: new Set<() => void>() };
  mqls.add(m);
  return {
    get matches() {
      return q.includes('max-width:900px') ? mobile : false;
    },
    media: q,
    onchange: null,
    addEventListener: (_: string, f: () => void) => m.cb.add(f),
    removeEventListener: (_: string, f: () => void) => m.cb.delete(f),
    addListener: (f: () => void) => m.cb.add(f),
    removeListener: (f: () => void) => m.cb.delete(f),
    dispatchEvent: () => false,
  };
}) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
window.scrollTo = (() => {}) as typeof window.scrollTo;
Element.prototype.scrollIntoView ??= () => {};
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};

// Тесты ставят адрес через history.replaceState до render(); браузер при этом событий не шлёт,
// поэтому стор адреса перечитывает location.hash сам (в приложении это делает replaceHash()).
for (const m of ['replaceState', 'pushState'] as const) {
  const orig = history[m].bind(history);
  history[m] = (...a: Parameters<History['replaceState']>) => {
    orig(...a);
    useHash.getState().sync();
  };
}

// Украинский словарь в приложении грузится лениво; в тестах — сразу, чтобы getFixedT('uk') работал без setLang.
await loadUk();

afterEach(() => cleanup());
