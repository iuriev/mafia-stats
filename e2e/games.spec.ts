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
  await main(page)
    .getByRole('button', { name: /^Показать все \d+ вечер/ })
    .click();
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

/** «Показать ещё» с 40 до 240 (порог 200): прокрутка не сбрасывается, карточка в окне остаётся на месте.
 *  Проверяется место карточки на экране, а не scrollY: ряды бывают разной высоты, и список сам сдвигает scrollY
 *  на разницу с оценкой, чтобы карточка не двигалась. */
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
    return { id: vis.id, top: vis.getBoundingClientRect().top };
  });
  await more.click(); // 240 — окно
  await expect(main(page).getByText('показано 240 из', { exact: false })).toBeVisible();
  await expect.poll(async () => cards(page).count()).toBeLessThan(60);
  await page.waitForTimeout(300); // отложенная прокрутка к игре (если бы была) успела бы сработать
  const after = await page.evaluate((id) => document.getElementById(id)?.getBoundingClientRect().top ?? null, before.id);
  expect(after, 'карточка, что была в окне, осталась на месте').not.toBeNull();
  expect(Math.abs(after! - before.top)).toBeLessThan(5);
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

/** Два imafia-игрока с наибольшим числом игр. */
function topPlayers(d: SiteData): [number, number] {
  const cnt = new Map<number, number>();
  for (const g of d.G) for (const p of g[6]) if (p[0] > 0) cnt.set(p[0], (cnt.get(p[0]) ?? 0) + 1);
  const [a, b] = [...cnt].sort((x, y) => y[1] - x[1]);
  return [a![0], b![0]];
}

test('после перехода к старой игре смена игрока кнопкой «Назад» и ссылкой: в «Играх» снова 40 карточек', async ({ page, request }) => {
  const [top, second] = topPlayers(await siteData(request));
  await page.goto(`/#overview-p${second}`);
  await waitReady(page, main(page).getByRole('heading', { level: 2, name: 'Вечер за вечером' }));
  // ссылка на другого игрока (новая запись в истории) и переход к его самой старой игре — лимит в сотни
  await page.evaluate((u) => (location.hash = `overview-p${u}`), top);
  await main(page)
    .getByRole('button', { name: /^Показать все \d+ вечер/ })
    .click();
  await main(page).locator('button[data-g]').last().click();
  await expect(page).toHaveURL(new RegExp(`#games-p${top}$`));
  // лимит поднят под самую старую игру: в списке все игры (setsize > 200)
  await expect(main(page).locator('article[style*="outline"]')).toBeInViewport();
  expect(Number(await cards(page).first().getAttribute('aria-setsize'))).toBeGreaterThan(200);
  // «Назад» дважды — снова second: лимит сброшен
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`#overview-p${second}$`));
  await page.evaluate(() => (location.hash = 'games'));
  await waitReady(page, games.ready(main(page)));
  await expect(main(page).getByText('показано 40 из', { exact: false })).toBeVisible();
  await expect(cards(page)).toHaveCount(40);
  // ссылкой снова на top (раньше у него был лимит в сотни): тоже 40
  await page.evaluate((u) => (location.hash = `games-p${u}`), top);
  await expect(page).toHaveURL(new RegExp(`#games-p${top}$`));
  await expect(main(page).getByText('показано 40 из', { exact: false })).toBeVisible();
});

test('«Рекорды клуба» → самая старая игра другого игрока: карточка прокручена в окно и обведена', async ({ page }) => {
  await page.goto('/#club');
  const recs = main(page).getByRole('heading', { level: 2, name: 'Рекорды клуба' });
  await waitReady(page, recs);
  const me = await page.evaluate(() => location.hash.match(/-(p\d+|f\d+)$/)?.[1]);
  // даты рекордов (кнопки «Открыть игру») с держателем; самая старая — у игрока не me
  const items = await main(page)
    .locator('[data-rec]')
    .evaluateAll((els) =>
      els.flatMap((el) =>
        [...el.querySelectorAll<HTMLButtonElement>('button[title="Открыть игру"]')].map((b) => ({
          rec: el.getAttribute('data-rec')!,
          date: b.textContent!.split('.').reverse().join('-'),
          i: [...el.querySelectorAll('button[title="Открыть игру"]')].indexOf(b),
        })),
      ),
    );
  items.sort((a, b) => a.date.localeCompare(b.date));
  const pick = items[0]!;
  await main(page).locator(`[data-rec="${pick.rec}"] button[title="Открыть игру"]`).nth(pick.i).click();
  await expect(page).toHaveURL(/#games-[pf]\d+$/);
  const card = main(page).locator('article[style*="outline"]');
  await expect(card).toBeInViewport();
  await expect(card).toHaveCSS('outline-style', 'solid');
  // карточка дальше первых 40: лимит поднят под игру, а не сброшен до 40 сменой игрока
  expect(Number(await card.getAttribute('aria-posinset'))).toBeGreaterThan(40);
  expect(page.url().endsWith(me ?? '__'), 'тест должен уйти к другому игроку').toBe(false);
});
