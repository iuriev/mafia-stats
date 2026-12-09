// Мелкие форматтеры и справочники (перенос из site/index.html).
import type { Role, Src } from './types';

/** Процент a из b, округлённый; при b=0 — «—». */
export const pct = (a: number, b: number): string => (b ? Math.round((a * 100) / b) + '%' : '—');
/** YYYY-MM-DD → ДД.ММ.ГГГГ. */
export const fd = (d: string): string => d.split('-').reverse().join('.');
/** Команда роли: 1 город (мирный, шериф), 2 мафия (мафия, дон). */
export const team = (r: number): 1 | 2 => (r >= 3 ? 2 : 1);
/** Среднее; для пустого массива 0. */
export const avg = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/** Названия ролей (русский — ключ перевода). */
export const RN: Record<Role, string> = { 1: 'Мирный', 2: 'Шериф', 3: 'Мафия', 4: 'Дон' };
/** Буквы ролей на значках. */
export const RL: Record<Role, string> = { 1: 'М', 2: 'Ш', 3: 'Ф', 4: 'Д' };
export const RE: Record<Role, string> = { 1: 'civilian', 2: 'sheriff', 3: 'mafia', 4: 'don' };

/** Названия источников данных (не переводятся). */
export const SRC_NAME: Readonly<Record<Src, string>> = { i: 'imafia', f: 'fiim', e: 'emotion' };
