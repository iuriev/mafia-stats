// Посетитель: все публичные вкладки, «Разбор игры» через видео, «Настройки», мобильное меню и оглавление,
// закрытость приватной части.
import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect, PUBLIC_TABS, openTab, title, main, waitReady, expectNoHScroll, burger, menuLink, who } from './fixtures';

for (const s of PUBLIC_TABS) {
  test(`вкладка ${s.tab} открывается`, async ({ page }) => {
    await openTab(page, s);
    await expect(page).toHaveURL(new RegExp(`#${s.tab}-p\\d+$`));
    await expectNoHScroll(page);
  });
}

test('все вкладки открываются из меню', async ({ page, mobile }) => {
  await openTab(page, PUBLIC_TABS[0]!);
  for (const s of PUBLIC_TABS.slice(1)) {
    await (await menuLink(page, mobile, s.menu)).click();
    await expect(title(page)).toHaveText(s.h1);
    await waitReady(page, s.ready(main(page)));
    await expectNoHScroll(page);
  }
});

test('«Визуализации → Партнёры»: точки считаются в публичном Web Worker\'е', async ({ page }) => {
  const worker = page.waitForEvent('worker');
  await openTab(page, PUBLIC_TABS.find((s) => s.tab === 'viz')!);
  expect(new URL((await worker).url()).pathname).toMatch(/^\/assets\/net\.worker-[\w-]+\.js$/);
  await expect(page.locator('[data-busy]')).toHaveCount(0);
  await expect(main(page).locator('#vzbox svg circle').first()).toBeVisible();
});

test('«Разбор игры» открывается из «Видео с играми»', async ({ page }) => {
  await openTab(page, PUBLIC_TABS.find((s) => s.tab === 'videos')!);
  await main(page).getByRole('link', { name: /Разбор игры/ }).first().click();
  await expect(title(page)).toHaveText('Разбор игры');
  await expect(page).toHaveURL(/#analysis\.[\w.-]+-p\d+$/);
  await expect(main(page).getByRole('heading', { level: 2, name: 'Игроки' })).toBeVisible();
  await expect(main(page).getByRole('heading', { level: 2, name: 'Ход игры' })).toBeVisible();
  await expectNoHScroll(page);
  await main(page).getByRole('link', { name: /К видео с играми/ }).click();
  await expect(title(page)).toHaveText('Видео с играми');
});

test('«Настройки»: на мобильном — страница с фильтрами, на десктопе — фильтры в шапке', async ({ page, mobile }) => {
  await page.goto('/#settings');
  const src = page.getByRole('group', { name: 'Источник данных' });
  if (mobile) {
    await expect(title(page)).toHaveText('Настройки');
    await expect(main(page).getByRole('group', { name: 'Источник данных' })).toBeVisible();
    await expect(main(page).getByRole('group', { name: 'Язык интерфейса' })).toBeVisible();
    await expect(main(page).getByLabel('Период')).toBeVisible();
    await expectNoHScroll(page);
  } else {
    // на десктопе «Настройки» нет — адрес уходит на «Обзор», фильтры живут в шапке
    await expect(title(page)).toHaveText('Обзор');
    await expect(page.getByRole('banner').getByRole('group', { name: 'Источник данных' })).toBeVisible();
    await expect(src).toHaveCount(1);
  }
});

test('фильтр источника меняет подзаголовок', async ({ page, mobile }) => {
  await openTab(page, PUBLIC_TABS[0]!);
  const sub = page.getByRole('banner').getByText(/игр клуба:/);
  const before = await sub.textContent();
  if (mobile) await (await menuLink(page, mobile, /^Настройки/)).click();
  await page.getByRole('group', { name: 'Источник данных' }).getByRole('button', { name: 'imafia' }).click();
  await expect(sub).not.toHaveText(before ?? '');
});

test.describe('мобильная версия', () => {
  test.beforeEach(({ mobile }) => test.skip(!mobile, 'только для 390 px'));

  test('меню открывается и закрывается', async ({ page }) => {
    await openTab(page, PUBLIC_TABS[0]!);
    const link = page.getByRole('link', { name: 'Соперники' });
    await expect(link).toBeHidden();
    await burger(page).click();
    await expect(burger(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(link).toBeVisible();
    await page.getByRole('button', { name: 'Закрыть меню' }).click();
    await expect(link).toBeHidden();
    await expect(burger(page)).toHaveAttribute('aria-expanded', 'false');
    // Esc тоже закрывает
    await burger(page).click();
    await expect(link).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(link).toBeHidden();
    // переход по ссылке закрывает меню
    await burger(page).click();
    await link.click();
    await expect(title(page)).toHaveText('Соперники');
    await expect(link).toBeHidden();
  });

  test('фильтры — в боковом меню, а не в шапке', async ({ page, mobile }) => {
    await openTab(page, PUBLIC_TABS[0]!);
    await expect(page.getByRole('banner').getByRole('group', { name: 'Источник данных' })).toHaveCount(0);
    await expect(page.getByRole('banner').getByRole('button', { name: /всего/ })).toHaveCount(0);
    await burger(page).click();
    // выбор игрока и ссылка на «Настройки» со сводкой фильтров — в меню
    await expect(who(page)).toBeVisible();
    const st = await menuLink(page, mobile, /^Настройки/);
    await expect(st).toContainText('За всё время');
    await st.click();
    await expect(title(page)).toHaveText('Настройки');
  });

  test('360 px: все вкладки без горизонтальной прокрутки', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const s of PUBLIC_TABS) {
      await openTab(page, s);
      await expectNoHScroll(page);
    }
    // «Разбор игры» — по первой ссылке из «Видео с играми»; «Настройки» — страница мобильной версии
    await openTab(page, PUBLIC_TABS.find((s) => s.tab === 'videos')!);
    await main(page).getByRole('link', { name: /Разбор игры/ }).first().click();
    await expect(title(page)).toHaveText('Разбор игры');
    await expect(main(page).getByRole('heading', { level: 2, name: 'Ход игры' })).toBeVisible();
    await expectNoHScroll(page);
    await page.goto('/#settings');
    await expect(title(page)).toHaveText('Настройки');
    await expectNoHScroll(page);
  });

  test('оглавление прокручивает к разделу', async ({ page }) => {
    await openTab(page, PUBLIC_TABS.find((s) => s.tab === 'seats')!);
    const toc = page.getByRole('navigation', { name: 'Разделы страницы' });
    await expect(toc).toBeVisible();
    const target = main(page).getByRole('heading', { level: 2, name: /^Меня убили первым/ });
    await expect(target).not.toBeInViewport();
    await toc.getByRole('button', { name: 'Убит первым' }).click();
    await expect(target).toBeInViewport();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  });
});

test.describe('предзагрузка чанка вкладки (плагин preload-tab)', () => {
  /** Карта «вкладка → файлы» из инлайн-скрипта index.html. */
  async function preloadMap(request: APIRequestContext): Promise<Record<string, string[]>> {
    const html = await (await request.get('/')).text();
    return JSON.parse(html.match(/var m=(\{.*?\});try\{/)![1]!) as Record<string, string[]>;
  }
  const started = (page: Page) =>
    page.evaluate(() => (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((e) => ({ u: new URL(e.name).pathname, s: e.startTime, end: e.responseEnd })));

  test('чанк открытой вкладки качается параллельно с главным, а не после него', async ({ page, request }) => {
    const map = await preloadMap(request);
    await page.goto('/#seats-p5686');
    await waitReady(page, main(page).getByRole('heading', { level: 2, name: /^Мой процент побед по месту$/ }));
    const res = await started(page);
    const entry = res.find((r) => /^\/assets\/index-[\w-]+\.js$/.test(r.u));
    const view = res.find((r) => r.u === map.seats![0]);
    expect(entry, 'главный чанк').toBeTruthy();
    expect(view, 'чанк «Рассадки»').toBeTruthy();
    expect(view!.s, 'чанк вкладки запрошен до окончания загрузки главного').toBeLessThan(entry!.end);
    // чанк «Обзора» не нужен — не качается
    expect(res.some((r) => r.u === map.overview![0])).toBe(false);
  });

  test('посетителю на адресе приватной вкладки — «Обзор», приватные файлы не запрашиваются', async ({ page, request }) => {
    const map = await preloadMap(request);
    await page.goto('/#forecast');
    await expect(title(page)).toHaveText('Обзор');
    const res = await started(page);
    expect(res.some((r) => r.u === map.overview![0])).toBe(true);
    expect(res.filter((r) => r.u.startsWith('/private/')).map((r) => r.u)).toEqual([]);
  });
});

test.describe('приватная часть закрыта', () => {
  test('приватных вкладок нет в меню, адрес приватной вкладки ведёт на «Обзор»', async ({ page, mobile }) => {
    await openTab(page, PUBLIC_TABS[0]!);
    if (mobile) await burger(page).click();
    for (const n of ['Подготовка к игре', 'Спросить', /^Ники/]) await expect(page.getByRole('link', { name: n })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();
    for (const t of ['forecast', 'ask', 'nicks']) {
      await page.goto('/#' + t);
      await expect(title(page)).toHaveText('Обзор');
      await expect(page).toHaveURL(/#overview-p\d+$/);
    }
  });

  test('приватные чанки посетителю не отдаются (404)', async ({ request }) => {
    const html = await (await request.get('/')).text();
    expect(html).toContain('window.__OWNER__=false');
    const chunks = new Set<string>();
    for (const m of html.matchAll(/<script\b[^>]*\bsrc="(\/[^"]+\.js)"/g)) {
      const js = await (await request.get(m[1]!)).text();
      for (const c of js.matchAll(/private\/[\w.-]+\.(?:js|css)/g)) chunks.add(c[0]);
    }
    expect(chunks.size, 'публичный скрипт ссылается на приватные чанки').toBeGreaterThan(0);
    for (const c of chunks) expect((await request.get('/' + c)).status(), c).toBe(404);
  });
});
