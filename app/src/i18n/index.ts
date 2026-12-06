// Перевод интерфейса: ключ — русская фраза (русский работает без словаря), uk.json — украинский.
// Склонения — плюралы i18next с count: «<ключ>_one/_few/_many/_other» в ru.json и uk.json.
// Приватная часть добавляет свои фразы через i18n.addResourceBundle('uk', 'translation', …, true).
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ruBase from './ru.json';
import ukBase from './uk.json';

/** Фразы разделов лежат рядом с ними: app/src/views/<вкладка>/{uk,ru}.json — сливаются с общими словарями. */
const merge = (base: Record<string, string>, mods: Record<string, { default: Record<string, string> }>) =>
  Object.assign({}, base, ...Object.values(mods).map((m) => m.default)) as Record<string, string>;
export const uk = merge(ukBase, import.meta.glob('../views/*/uk.json', { eager: true }));
export const ru = merge(ruBase, import.meta.glob('../views/*/ru.json', { eager: true }));

export type Lang = 'ru' | 'uk';
export const TITLE: Record<Lang, string> = {
  ru: 'Мафия: статистика · Cappuccino Mafia Club',
  uk: (uk as Record<string, string>)['Мафия: статистика · Cappuccino Mafia Club'] ?? 'Мафия: статистика · Cappuccino Mafia Club',
};

/** Язык из localStorage mafLang (как в старом коде: всё, кроме 'uk', — русский). */
export function savedLang(): Lang {
  try {
    return localStorage.getItem('mafLang') === 'uk' ? 'uk' : 'ru';
  } catch {
    return 'ru';
  }
}

/** Выставляет <html lang> и заголовок вкладки. */
export function applyDocLang(l: Lang): void {
  document.documentElement.lang = l;
  document.title = TITLE[l];
}

/** Переключение языка: i18next, localStorage, <html lang>, document.title. */
export async function setLang(l: Lang): Promise<void> {
  try {
    localStorage.setItem('mafLang', l);
  } catch {
    /* приватный режим */
  }
  await i18n.changeLanguage(l);
  applyDocLang(l);
}

void i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru }, uk: { translation: uk } },
  lng: savedLang(),
  fallbackLng: 'ru',
  keySeparator: false,
  nsSeparator: false,
  returnEmptyString: false,
  returnNull: false,
  interpolation: { escapeValue: false },
  initAsync: false,
});

export default i18n;
