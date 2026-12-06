// Адрес страницы #вкладка[.арг]-p123|f45: прямые ссылки, «назад»/«вперёд», смена игрока.
import { test, expect, PUBLIC_TABS, openTab, title, main, waitReady, menuLink, siteData, burger, who } from './fixtures';

const tab = (t: string) => PUBLIC_TABS.find((s) => s.tab === t)!;

test('адрес без игрока дополняется кодом игрока по умолчанию', async ({ page }) => {
  await page.goto('/#rivals');
  await expect(title(page)).toHaveText('Соперники');
  await expect(page).toHaveURL(/#rivals-p5686$/);
  await page.goto('/#no-such-tab');
  await expect(title(page)).toHaveText('Обзор');
  await expect(page).toHaveURL(/#overview-p5686$/);
});

test('#вкладка-p<uid> открывает раздел нужного игрока', async ({ page, request }) => {
  const d = await siteData(request);
  // второй по числу игр игрок imafia (кроме владельца)
  const cnt = new Map<number, number>();
  for (const g of d.G) for (const p of g[6]) if (p[0] > 0 && p[0] !== 5686) cnt.set(p[0], (cnt.get(p[0]) ?? 0) + 1);
  const uid = [...cnt].sort((a, b) => b[1] - a[1])[0]![0];
  await page.goto(`/#seats-p${uid}`);
  await waitReady(page, tab('seats').ready(main(page)));
  await expect(page).toHaveURL(new RegExp(`#seats-p${uid}$`));
  await expect(page.getByText(d.PL[uid]!, { exact: true }).first()).toBeAttached();
  await expect(who(page)).toContainText(d.PL[uid]!);
});

test('#вкладка-f<индекс> открывает игрока только с fiim', async ({ page, request }) => {
  const d = await siteData(request);
  const i = d.FN.findIndex((n) => !d.FM[n]);
  test.skip(i < 0, 'все ники fiim связаны с imafia');
  await page.goto(`/#overview-f${i}`);
  await waitReady(page, tab('overview').ready(main(page)));
  await expect(page).toHaveURL(new RegExp(`#overview-f${i}$`));
  await expect(who(page)).toContainText(d.FN[i]!);
  await expect(who(page)).toContainText('только fiim');
});

test('#compare.<код>-<код>: сравнение двух игроков по прямой ссылке', async ({ page }) => {
  await openTab(page, tab('compare'));
  // первый из предложенных соперников
  const cand = main(page).getByRole('button', { name: /\d+ игр/ }).first();
  await cand.click();
  await expect(page).toHaveURL(/#compare\.[pf]\d+-p5686$/);
  await expect(main(page).getByRole('button', { name: 'Поменять местами' })).toBeVisible();
  await expect(main(page).getByText('Общее', { exact: true })).toBeVisible();
  const url = page.url();
  // прямая ссылка в новой вкладке открывает то же
  const p2 = await page.context().newPage();
  await p2.goto(url);
  await expect(main(p2).getByRole('button', { name: 'Поменять местами' })).toBeVisible();
  await expect(p2).toHaveURL(url);
  await p2.close();
  // «назад» — к выбору соперника
  await page.goBack();
  await expect(page).toHaveURL(/#compare-p5686$/);
  await expect(main(page).getByRole('heading', { level: 2, name: /^Сравнить .+ с игроком$/ })).toBeVisible();
});

test('«назад» и «вперёд» переключают вкладки', async ({ page, mobile }) => {
  await openTab(page, tab('overview'));
  await (await menuLink(page, mobile, 'Соперники')).click();
  await expect(title(page)).toHaveText('Соперники');
  await (await menuLink(page, mobile, 'Игры')).click();
  await expect(title(page)).toHaveText('Игры');
  await page.goBack();
  await expect(title(page)).toHaveText('Соперники');
  await expect(page).toHaveURL(/#rivals-p5686$/);
  await page.goBack();
  await expect(title(page)).toHaveText('Обзор');
  await page.goForward();
  await expect(title(page)).toHaveText('Соперники');
  await page.goForward();
  await expect(title(page)).toHaveText('Игры');
  await expect(page).toHaveURL(/#games-p5686$/);
});

test('смена игрока через выбор игрока: вкладка остаётся, адрес и данные — нового игрока', async ({ page, mobile }) => {
  await openTab(page, tab('rivals'));
  if (mobile) await burger(page).click();
  await expect(who(page)).toContainText('KHARKIV');
  await who(page).click();
  const search = page.getByRole('searchbox', { name: 'Найти игрока' });
  await expect(search).toBeFocused();
  const opt = page.getByRole('option').nth(1);
  const nick = (await opt.innerText()).split('\n').find((s) => s.trim())!.replace(/\s+fiim$/, '').trim();
  await search.fill(nick);
  await page.getByRole('option', { name: new RegExp(nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
  await expect(page).not.toHaveURL(/-p5686$/);
  await expect(page).toHaveURL(/#rivals-[pf]\d+$/);
  await expect(title(page)).toHaveText('Соперники');
  await expect(who(page)).toContainText(nick);
  await waitReady(page, tab('rivals').ready(main(page)));
  // «назад» возвращает прежнего игрока
  await page.goBack();
  await expect(page).toHaveURL(/#rivals-p5686$/);
  if (mobile && (await burger(page).getAttribute('aria-expanded')) !== 'true') await burger(page).click();
  await expect(who(page)).toContainText('KHARKIV');
});
