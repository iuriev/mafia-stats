// Владелец (cookie из e2e/auth.setup.ts): «Подготовка к игре», «Ники», «Спросить».
// Ничего не записывается: PUT/POST /api/nickmap и /api/ask перехватываются, тест требует, чтобы их не было
// (правки ников ушли бы в KV, вопросы — в платный API).
import { existsSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, AUTH_FILE, ownerPassword, title, main, waitReady, expectNoHScroll, menuLink, siteData } from './fixtures';

test.use({ storageState: async ({}, use) => use(existsSync(AUTH_FILE) ? AUTH_FILE : { cookies: [], origins: [] }) });

let writes: string[] = [];
test.beforeEach(async ({ page }) => {
  test.skip(!ownerPassword(), 'нет OWNER_PASSWORD и .dev.vars — тесты владельца пропущены');
  test.skip(!existsSync(AUTH_FILE), 'вход владельца не выполнен (см. шаг setup)');
  writes = [];
  await page.route('**/api/ask', (r) => {
    writes.push('ask ' + r.request().method());
    return r.fulfill({ status: 503, json: { error: 'e2e: запрос заблокирован' } });
  });
  await page.route('**/api/nickmap', (r) => {
    if (r.request().method() === 'GET') return r.continue();
    writes.push('nickmap ' + r.request().method());
    return r.fulfill({ json: { ok: true } });
  });
});
test.afterEach(() => expect(writes, 'запросы на запись/в платный API').toEqual([]));

async function openPriv(page: Page, mobile: boolean, menu: string | RegExp, h1: string | RegExp) {
  await page.goto('/#overview');
  await expect(page.getByRole('button', { name: 'Выйти', includeHidden: true })).toBeAttached();
  await waitReady(page);
  await (await menuLink(page, mobile, menu)).click();
  await expect(title(page)).toContainText(h1);
  await expect(title(page)).toContainText('Приватно');
  await waitReady(page);
}

test('приватные вкладки есть в меню', async ({ page, mobile }) => {
  await page.goto('/#overview');
  await waitReady(page);
  for (const n of ['Как прошёл год', 'Подготовка к игре', 'Спросить', /^Ники игроков/]) await expect(await menuLink(page, mobile, n)).toBeVisible();
});

test('«Как прошёл год»: итоги, выбор года, клетка открывает игру', async ({ page, mobile }) => {
  await openPriv(page, mobile, 'Как прошёл год', 'Как прошёл год');
  for (const h of ['Весь год по играм', 'Пики года', 'Победы на каждой роли', 'Люди года', 'В эфире'])
    await expect(main(page).getByRole('heading', { name: h })).toBeVisible();
  await expect(main(page).getByText('длились речи')).toBeVisible();
  await expectNoHScroll(page);
  await main(page).getByRole('button', { name: '2025' }).click();
  await expect(page).toHaveURL(/#year\.2025-p5686$/);
  await expectNoHScroll(page);
  await main(page)
    .getByRole('button', { name: /100-я игра$/ })
    .click();
  await expect(title(page)).toHaveText('Игры');
});

test('«Подготовка к игре»: список ников → прогноз', async ({ page, mobile, request }) => {
  await openPriv(page, mobile, 'Подготовка к игре', 'Подготовка к игре');
  await expect(page).toHaveURL(/#forecast-p5686$/);
  // десять самых частых игроков последних вечеров
  const d = await siteData(request);
  const cnt = new Map<number, number>();
  for (const g of d.G.slice(-300)) for (const p of g[6]) if (p[0] > 0) cnt.set(p[0], (cnt.get(p[0]) ?? 0) + 1);
  const nicks = [...cnt]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([u]) => d.PL[u]!);
  const box = main(page).getByRole('textbox', { name: 'Кто сегодня играет' });
  await box.fill(nicks.map((n, i) => `${i + 1}. ${n}`).join('\n'));
  await main(page).getByRole('button', { name: 'Составить прогноз' }).click();
  await expect(main(page).getByRole('heading', { level: 2, name: 'Прогноз: кто какое место займёт' })).toBeVisible();
  await expect(main(page).getByText(new RegExp(`^· \\d+ из ${nicks.length}$`))).toBeVisible();
  await expectNoHScroll(page);
  await main(page).getByRole('button', { name: 'Очистить' }).click();
  await expect(box).toHaveValue('');
});

test('«Подготовка к игре»: «Скрыть» убирает факт до перезагрузки страницы', async ({ page, mobile, request }) => {
  await openPriv(page, mobile, 'Подготовка к игре', 'Подготовка к игре');
  const d = await siteData(request);
  const cnt = new Map<number, number>();
  for (const g of d.G.slice(-300)) for (const p of g[6]) if (p[0] > 0) cnt.set(p[0], (cnt.get(p[0]) ?? 0) + 1);
  const nicks = [...cnt]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([u]) => d.PL[u]!);
  await main(page).getByRole('textbox', { name: 'Кто сегодня играет' }).fill(nicks.join('\n'));
  await main(page).getByRole('button', { name: 'Составить прогноз' }).click();
  const panel = page.locator('#fcfacts');
  await expect(main(page).getByRole('heading', { level: 2, name: 'Интересные факты о сегодняшних игроках' })).toBeVisible();
  const items = panel.getByRole('listitem');
  const n = await items.count();
  test.skip(n === 0, 'у этого состава нет фактов');
  const first = items.first();
  const txt = (await first.locator('p').textContent())!;
  await expectNoHScroll(page);
  await first.getByRole('button', { name: 'Скрыть' }).click();
  await expect(panel.getByText(txt, { exact: true })).toHaveCount(0);
  // ничего не сохраняется: после перезагрузки факт снова на месте (состав — в настройках, прогноз — заново)
  await page.reload();
  await waitReady(page);
  const btn = main(page).getByRole('button', { name: 'Составить прогноз' });
  if (await btn.isVisible()) await btn.click();
  await expect(panel.getByText(txt, { exact: true })).toBeVisible();
});

test("прогноз считается в Web Worker'е из dist/private/: владельцу JS без кэша, посетителю 404", async ({ page, mobile, request, playwright, baseURL }) => {
  await openPriv(page, mobile, 'Подготовка к игре', 'Подготовка к игре');
  const d = await siteData(request);
  const nicks = Object.values(d.PL).slice(0, 2);
  await main(page).getByRole('textbox', { name: 'Кто сегодня играет' }).fill(nicks.join('\n'));
  const res = page.waitForResponse((r) => /\/private\/sim\.worker-[\w-]+\.js$/.test(new URL(r.url()).pathname));
  const worker = page.waitForEvent('worker');
  await main(page).getByRole('button', { name: 'Составить прогноз' }).click();
  const r = await res;
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type'] ?? '').toMatch(/javascript/);
  expect(r.headers()['cache-control'] ?? '').toMatch(/no-store/);
  expect((await worker).url()).toBe(r.url());
  await expect(main(page).getByRole('heading', { level: 2, name: 'Прогноз: кто какое место займёт' })).toBeVisible();
  await expect(page.locator('[data-busy]')).toHaveCount(0);
  const anon = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  expect((await anon.get(new URL(r.url()).pathname)).status()).toBe(404);
  await anon.dispose();
});

test('«Ники»: таблица сопоставления открывается (без сохранения)', async ({ page, mobile }) => {
  await openPriv(page, mobile, /^Ники игроков/, /Ники игроков/);
  await expect(main(page).getByRole('heading', { level: 2, name: 'Сопоставление ников' })).toBeVisible();
  await expect(main(page).getByRole('searchbox', { name: 'Поиск ника' })).toBeVisible();
  await expect(main(page).getByRole('table').first()).toBeVisible();
  await expectNoHScroll(page);
});

test('«Спросить»: раздел и поле вопроса есть (без отправки)', async ({ page, mobile }) => {
  await openPriv(page, mobile, 'Спросить', 'Спросить');
  await expect(main(page).getByRole('heading', { level: 2, name: 'Спроси что угодно про игры' })).toBeVisible();
  await expect(main(page).getByRole('textbox').first()).toBeVisible();
  await expect(main(page).getByRole('heading', { level: 2, name: 'Готовые вопросы' })).toBeVisible();
  await expectNoHScroll(page);
});

test('приватный чанк отдаётся владельцу и не кэшируется публично', async ({ page, request }) => {
  await page.goto('/');
  const html = await page.content();
  expect(html).toContain('window.__OWNER__=true');
  const pub = await (await request.get('/')).text();
  let chunk = '';
  for (const m of pub.matchAll(/<script\b[^>]*\bsrc="(\/[^"]+\.js)"/g)) {
    chunk ||= (await (await request.get(m[1]!)).text()).match(/private\/[\w.-]+\.js/)?.[0] ?? '';
  }
  expect(chunk).not.toBe('');
  const r = await page.request.get('/' + chunk);
  expect(r.status()).toBe(200);
  expect(r.headers()['cache-control'] ?? '').toMatch(/no-store/);
});
