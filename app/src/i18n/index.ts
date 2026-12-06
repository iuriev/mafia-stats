// Перевод интерфейса: ключ — русская фраза (русский работает без словаря), uk.json — украинский.
// Склонения — плюралы i18next с count: «<ключ>_one/_few/_many/_other» в ru.json и uk.json.
// Украинский словарь (общий + разделов, ./uk.ts) — отдельный чанк: грузится только при языке «Укр»
// (loadUk; при сохранённом mafLang=uk main.tsx ждёт его до первой отрисовки).
// Приватная часть добавляет свои фразы через i18n.addResourceBundle('uk', 'translation', …, true, true).
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ruBase from './ru.json';

/** Фразы разделов лежат рядом с ними: app/src/views/<вкладка>/ru.json — сливаются с общим словарём. */
export const ru = Object.assign(
  {},
  ruBase,
  ...Object.values(import.meta.glob<{ default: Record<string, string> }>('../views/*/ru.json', { eager: true })).map((m) => m.default),
) as Record<string, string>;

export type Lang = 'ru' | 'uk';
const TITLE = 'Мафия: статистика · Cappuccino Mafia Club';

/** Язык из localStorage mafLang (как в старом коде: всё, кроме 'uk', — русский). */
export function savedLang(): Lang {
  try {
    return localStorage.getItem('mafLang') === 'uk' ? 'uk' : 'ru';
  } catch {
    return 'ru';
  }
}

let ukLoad: Promise<void> | undefined;
/** Загрузить украинский словарь (один раз). Фразы приватной части, добавленные раньше, не перетираются
 *  (overwrite=false): у владельца приватный словарь мог загрузиться до переключения на «Укр». */
export function loadUk(): Promise<void> {
  ukLoad ??= import('./uk').then(
    ({ uk }) => void i18n.addResourceBundle('uk', 'translation', uk, true, false),
    (e: unknown) => {
      ukLoad = undefined; // сбой сети — следующая попытка загрузит заново
      throw e;
    },
  );
  return ukLoad;
}

/** Выставляет <html lang> и заголовок вкладки. */
export function applyDocLang(l: Lang): void {
  document.documentElement.lang = l;
  document.title = i18n.getFixedT(l)(TITLE);
}

/** Переключение языка: словарь (для «Укр»), i18next, localStorage, <html lang>, document.title. */
export async function setLang(l: Lang): Promise<void> {
  if (l === 'uk') await loadUk();
  try {
    localStorage.setItem('mafLang', l);
  } catch {
    /* приватный режим */
  }
  await i18n.changeLanguage(l);
  applyDocLang(l);
}

void i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru } },
  lng: savedLang(),
  fallbackLng: 'ru',
  keySeparator: false,
  nsSeparator: false,
  returnEmptyString: false,
  returnNull: false,
  interpolation: { escapeValue: false },
  initAsync: false,
});

/** Готовность к первой отрисовке: при сохранённом «Укр» — загруженный словарь. Не загрузился (сеть) —
 *  интерфейс на русском, чтобы не остаться с белым экраном. */
export const langReady: Promise<void> =
  savedLang() === 'uk' ? loadUk().catch(() => void i18n.changeLanguage('ru')) : Promise.resolve();

export default i18n;
