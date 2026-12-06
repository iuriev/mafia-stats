// «Игры»: длинный список (больше 200 карточек) рисуется окном — проверка, что прокрутка, переход к старой игре
// и «Показать ещё» на пороге работают как у полного списка.
import { test, expect, main, waitReady, siteData, PUBLIC_TABS, type SiteData } from './fixtures';
import type { Page } from '@playwright/test';

const games = PUBLIC_TABS.find((s) => s.tab === 'games')!;
const cards = (page: Page) => main(page).getByRole('article');

/** Игрок imafia с наибольшим числом игр (у него «Вечер за вечером» уходит дальше всего в прошлое). */
function topPlayer(d: SiteData): number {
  const cnt = new Map<number, number>();
  for (const g of d.G) for (const p of g[6]) if (p[0] > 0) cnt.set(p[0], (cnt.get(p[0]) ?? 0) + 1);
  return [...cnt].sort((a, b) => b[1] - a[1])[0]![0];
}

test('переход к самой старой игре из «Вечер за вечером»: карточка прокручена в окно и обведена', async ({ page, request }) => {
  const uid = topPlayer(await siteData(request));
  await page.goto(`/#overview-p${uid}`);
  await waitReady(page, main(page).getByRole('heading', { level: 2, name: 'Вечер за вечером' }));
  await main(page).getByRole('button', { name: /^Показать все \d+ вечер/ }).click();
  // фишка игры: текст — буква роли, название игры — в title
  const chip = main(page).locator('button[data-g]').last();
  // «fiim · игра 12 · Я мирный · победа» → заголовок карточки «fiim · игра 12»
  const name = (await chip.getAttribute('title'))!.split(' · ').slice(0, -2).join(' · ');
  await chip.click();
  await expect(page).toHaveURL(new RegExp(`#games-p${uid}$`));
  const card = cards(page).filter({ has: page.getByText(name, { exact: true }) });
  await expect(card).toBeInViewport();
  await expect(card).toHaveCSS('outline-style', 'solid');
  const size = Number(await card.getAttribute('aria-setsize'));
  expect(size, 'список длиннее порога виртуализации').toBeGreaterThan(200);
  expect(Number(await card.getAttribute('aria-posinset'))).toBeGreaterThan(size - 40);
  // в DOM — только ряды у окна
  expect(await cards(page).count()).toBeLessThan(60);

  // прокрутка в самое начало и в самый конец: крайние карточки появляются
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(cards(page).first()).toHaveAttribute('aria-posinset', '1');
  await expect(cards(page).first()).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = main(page).locator(`article[aria-posinset="${size}"]`);
  await expect(last).toBeInViewport();
});

/** «Показать ещё» с 40 до 240 (порог 200): прокрутка не сбрасывается, карточка в окне остаётся на месте. */
async function crossThreshold(page: Page): Promise<void> {
  const more = main(page).getByRole('button', { name: /^Показать ещё \d+$/ });
  // до 200 — обычная сетка: все карточки в DOM (Ctrl+F находит любую)
  for (let n = 40; n < 200; n += 40) {
    await more.click();
    await expect(main(page).getByText(`показано ${n + 40} из`, { exact: false })).toBeVisible();
  }
  await expect(cards(page)).toHaveCount(200);
  await more.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('main article')].find((e) => e.getBoundingClientRect().top > 0)!;
    return { y: scrollY, id: vis.id, top: vis.getBoundingClientRect().top };
  });
  await more.click(); // 240 — окно
  await expect(main(page).getByText('показано 240 из', { exact: false })).toBeVisible();
  await expect.poll(async () => cards(page).count()).toBeLessThan(60);
  await page.waitForTimeout(300); // отложенная прокрутка к игре (если бы была) успела бы сработать
  const after = await page.evaluate((id) => ({ y: scrollY, top: document.getElementById(id)?.getBoundingClientRect().top ?? null }), before.id);
  expect(Math.abs(after.y - before.y)).toBeLessThan(5);
  expect(after.top, 'карточка, что была в окне, осталась на месте').not.toBeNull();
  expect(Math.abs(after.top! - before.top)).toBeLessThan(5);
}

test('«Показать ещё» через порог: прокрутка не сбрасывается, карточка остаётся на месте', async ({ page }) => {
  await page.goto('/#games');
  await waitReady(page, games.ready(main(page)));
  await main(page).getByRole('button', { name: 'Все игры клуба' }).click();
  await crossThreshold(page);
});

test('переход к свежей игре, потом «Показать ещё» через порог: страницу не тянет обратно к игре', async ({ page }) => {
  await page.goto('/#overview');
  await waitReady(page, main(page).getByRole('heading', { level: 2, name: 'Вечер за вечером' }));
  await main(page).locator('button[data-g]').first().click();
  await waitReady(page, games.ready(main(page)));
  await expect(main(page).getByText('показано 40 из', { exact: false })).toBeVisible();
  await crossThreshold(page);
});
