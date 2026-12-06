// Кэш данных у посетителя (scripts/data-version.mjs): data.json качается один раз — по адресу с хэшем из window.__DATA__
// (preload в index.html и fetch в stores/data.ts — один запрос), а при следующем входе берётся из кэша браузера без запроса.
// page.route здесь не использовать: перехват отключает HTTP-кэш. Смену данных проверяет scripts/check-data-cache.mjs.
import type { Page } from '@playwright/test';
import { test, expect, main, waitReady } from './fixtures';

const PAGE = /^\/(index\.html)?$/;

/** Зайти на «Обзор» и вернуть адреса запросов (pathname) и предупреждения консоли про preload. */
async function visit(page: Page): Promise<{ paths: string[]; warn: string[]; ver: { data: string; videos: string; vlist: string } }> {
  const paths: string[] = [];
  const warn: string[] = [];
  page.on('request', (r) => paths.push(new URL(r.url()).pathname));
  page.on('console', (m) => m.type() === 'warning' && /preload/i.test(m.text()) && warn.push(m.text()));
  await page.goto('/#overview');
  await waitReady(page, page.getByRole('main').getByRole('heading', { level: 2, name: /^Процент побед по ходу игр$/ }));
  const ver = await page.evaluate(() => (window as unknown as { __DATA__: { data: string; videos: string; vlist: string } }).__DATA__);
  return { paths, warn, ver };
}

test('data: один запрос по адресу с хэшем, при следующем входе — из кэша', async ({ page, context }) => {
  const first = await visit(page);
  expect(first.ver.data).toMatch(/^\/assets\/data-[0-9a-f]{10}\.json$/);
  expect(first.paths.filter((p) => p.endsWith('.json'))).toEqual([first.ver.data]);
  expect(first.warn, 'preload data не переиспользован').toEqual([]);

  const page2 = await context.newPage();
  const second = await visit(page2);
  expect(second.ver).toEqual(first.ver);
  expect(
    second.paths.filter((p) => PAGE.test(p)),
    'страница запрашивается заново',
  ).toHaveLength(1);
  const size = await page2.evaluate(
    (u) => (performance.getEntriesByName(new URL(u, location.href).href)[0] as PerformanceResourceTiming | undefined)?.transferSize ?? -1,
    second.ver.data,
  );
  expect(size, 'data скачан заново, а не взят из кэша (-1 — не загружен)').toBe(0);
  await page2.close();
});

test('видео по частям: «Видео с играми» качает список и файлы видимых игр, разбор — файл своей игры, полная база — нет', async ({ page }) => {
  const paths: string[] = [];
  page.on('request', (r) => paths.push(new URL(r.url()).pathname));
  await page.goto('/#videos');
  const an = main(page)
    .getByRole('link', { name: /Разбор игры/ })
    .first();
  await waitReady(page, an);
  const first = main(page).getByRole('article').first();
  await expect(first.getByText('Загружаю речи…')).toHaveCount(0);
  const ver = await page.evaluate(() => (window as unknown as { __DATA__: { videos: string; vlist: string } }).__DATA__);
  expect(ver.vlist).toMatch(/^\/assets\/vlist-[0-9a-f]{10}\.json$/);
  expect(paths).toContain(ver.vlist);
  const games = paths.filter((p) => /^\/assets\/v\/[\w.-]+-[0-9a-f]{10}\.json$/.test(p));
  expect(games.length).toBeGreaterThan(0);
  expect(games.length, 'речи грузятся только для карточек у экрана').toBeLessThan(30);
  await an.click();
  await expect(main(page).getByRole('heading', { level: 2, name: 'Ход игры' })).toBeVisible();
  expect(paths.filter((p) => p.startsWith('/assets/v/')).length).toBeLessThanOrEqual(games.length + 1);
  expect(paths).not.toContain(ver.videos);
  expect(paths).not.toContain('/videos.json');
});
