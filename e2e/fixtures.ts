// Общее для e2e: опция проекта `mobile`, сбор ошибок консоли (тест падает, если они были), хелперы.
// Локаторы — по ролям и видимому тексту, не по CSS-классам (классы станут CSS Modules).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, expect, type Page, type Locator, type APIRequestContext } from '@playwright/test';

export interface E2EOptions {
  /** Проект с мобильной шириной (390 px). */
  mobile: boolean;
}

interface Fixtures {
  /** Ошибки консоли и pageerror за тест; в конце теста должны быть пустыми. */
  errors: string[];
}

export const test = base.extend<E2EOptions & Fixtures>({
  mobile: [false, { option: true }],
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console: ${m.text()}`);
      });
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      await use(errors);
      expect(errors, 'ошибки в консоли страницы').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Состояние входа владельца (папка в .gitignore). */
export const AUTH_FILE = resolve(import.meta.dirname, '.auth/owner.json');

/** Пароль владельца — как в scripts/smoke.mjs: OWNER_PASSWORD или строка из .dev.vars (E2E_NO_OWNER=1 — без владельца).
 *  Значение нигде не выводится. */
export function ownerPassword(): string | undefined {
  if (process.env.E2E_NO_OWNER) return undefined; // проверить прогон «как в CI», без владельца
  if (process.env.OWNER_PASSWORD) return process.env.OWNER_PASSWORD;
  try {
    return (
      readFileSync(resolve(import.meta.dirname, '../.dev.vars'), 'utf8')
        .match(/^OWNER_PASSWORD=(.*)$/m)?.[1]
        ?.trim() || undefined
    );
  } catch {
    return undefined;
  }
}

/** Публичные вкладки: адрес, заголовок h1 (рус/укр) и признак, что раздел дорисовался. */
export interface TabSpec {
  tab: string;
  menu: string;
  h1: RegExp;
  uk: RegExp;
  ready: (main: Locator) => Locator;
}
const h2 = (re: RegExp) => (main: Locator) => main.getByRole('heading', { level: 2, name: re }).first();
export const PUBLIC_TABS: TabSpec[] = [
  { tab: 'overview', menu: 'Обзор', h1: /^Обзор$/, uk: /^Огляд$/, ready: h2(/^Процент побед по ходу игр$/) },
  { tab: 'first-night', menu: 'Первая ночь', h1: /^Первая ночь$/, uk: /^Перша ніч$/, ready: h2(/^Кого мы убиваем первым/) },
  { tab: 'rivals', menu: 'Соперники', h1: /^Соперники$/, uk: /^Суперники$/, ready: h2(/^Вместе и против$/) },
  { tab: 'compare', menu: 'Сравнение', h1: /^Сравнение$/, uk: /^Порівняння$/, ready: h2(/^Сравнить .+ с игроком$/) },
  { tab: 'seats', menu: 'Рассадка', h1: /^Рассадка$/, uk: /^Розсадка$/, ready: h2(/^Мой процент побед по месту$/) },
  { tab: 'games', menu: 'Игры', h1: /^Игры$/, uk: /^Ігри$/, ready: (m) => m.getByRole('heading', { level: 3, name: /игра #\d+/ }).first() },
  { tab: 'viz', menu: 'Визуализации', h1: /^Визуализации$/, uk: /^Візуалізації$/, ready: h2(/^Партнёры и соперники/) },
  { tab: 'videos', menu: 'Видео с играми', h1: /^Видео с играми$/, uk: /^Відео з іграми$/, ready: (m) => m.getByRole('link', { name: /Разбор игры/ }).first() },
  { tab: 'club', menu: 'Игроки и рейтинг', h1: /Игроки и рейтинг клуба$/, uk: /Гравці та рейтинг клубу$/, ready: h2(/^Игроки клуба по ролям$/) },
  { tab: 'evening', menu: 'Карточка вечера', h1: /Карточка вечера$/, uk: /Картка вечора$/, ready: h2(/^Места вечера$/) },
];

/** Основное содержимое страницы. */
export const main = (page: Page) => page.getByRole('main');
/** Заголовок вкладки (h1 в шапке). */
export const title = (page: Page) => page.getByRole('heading', { level: 1 });

/** Дождаться, пока данные загружены и раздел нарисован. */
export async function waitReady(page: Page, ready?: Locator): Promise<void> {
  await expect(page.getByText(/^Загружаю данные…|^Завантажую дані…|^Проверяю доступ…|^Перевіряю доступ…/)).toHaveCount(0);
  if (ready) await expect(ready).toBeVisible();
}

/** Открыть вкладку по адресу и дождаться её содержимого. */
export async function openTab(page: Page, s: TabSpec): Promise<void> {
  await page.goto('/#' + s.tab);
  await expect(title(page)).toHaveText(s.h1);
  await waitReady(page, s.ready(main(page)));
}

/** Нет горизонтальной прокрутки страницы. */
export async function expectNoHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  expect(r.sw, `ширина документа ${r.sw} > окна ${r.iw}`).toBeLessThanOrEqual(r.iw);
}

/** Кнопка выбора игрока (на мобильном — в боковом меню, поэтому ищется и в скрытом). */
export const who = (page: Page) => page.getByRole('button', { name: /\d+ (игр|игра|игры|гра|гри|ігор) (всего|усього)/, includeHidden: true });

/** Кнопка мобильного меню. */
export const burger = (page: Page) => page.getByRole('button', { name: /^(Открыть меню|Відкрити меню)$/ });

/** Ссылка в боковом меню (на мобильном меню сначала открывается). */
export async function menuLink(page: Page, mobile: boolean, name: string | RegExp): Promise<Locator> {
  if (mobile && (await burger(page).getAttribute('aria-expanded')) !== 'true') await burger(page).click();
  const nav = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: /^(Обзор|Огляд)$/ }) });
  const link = nav.getByRole('link', { name: typeof name === 'string' ? new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') : name });
  await expect(link).toBeVisible();
  return link;
}

/** Данные сайта (для кодов игроков и списка ников; числа не хардкодим — данные обновляются каждый день). */
export interface SiteData {
  PL: Record<string, string>;
  FN: string[];
  FM: Record<string, [number, string]>;
  EP?: Record<string, string>;
  G: [number, string, string, number, string, number, [number, number, ...unknown[]][], number][];
  updated: string;
}
let cache: SiteData | null = null;
export async function siteData(request: APIRequestContext): Promise<SiteData> {
  if (!cache) cache = (await (await request.get('/data.json')).json()) as SiteData;
  return cache;
}

/** Все ники (imafia, fiim и emotion) — их не переводят, поэтому они исключаются из проверки букв в «Укр». */
export async function allNicks(request: APIRequestContext): Promise<string[]> {
  const d = await siteData(request);
  return [...new Set([...Object.values(d.PL), ...d.FN, ...Object.values(d.EP || {})])].filter(Boolean).sort((a, b) => b.length - a.length);
}
