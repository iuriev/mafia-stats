/** Разметка ключа перевода, который передаётся в t() не литералом (строки в K('…') проверяет private/i18n.test.ts). */
export const K = <T extends string>(s: T): T => s;
