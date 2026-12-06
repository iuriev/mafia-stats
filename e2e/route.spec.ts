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
  // первый из предложенных соперников — в выпадающем списке «Второй игрок»
  await main(page).getByRole('button', { name: 'Второй игрок' }).click();
  await main(page).getByRole('listbox', { name: 'Второй игрок' }).getByRole('option').first().click();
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

test('#compare.<A>.<B>-<код>: любые два игрока, ⇄, ссылка; игрок сайта не меняется', async ({ page, mobile, request }) => {
  const d = await siteData(request);
  await openTab(page, tab('compare'));
  // двое частых соседей с imafia (в начале списка «Второй игрок»): первый — справа, второй — слева
  await main(page).getByRole('button', { name: 'Второй игрок' }).click();
  const opts = main(page).getByRole('listbox', { name: 'Второй игрок' }).getByRole('option');
  const codes = (await opts.evaluateAll((els) => els.slice(0, 8).map((e) => e.getAttribute('data-code')!))).filter((c) => c.startsWith('p')).slice(0, 2);
  expect(codes).toHaveLength(2);
  const [b, a] = codes as [string, string];
  await opts.and(page.locator(`[data-code="${b}"]`)).click();
  await expect(page).toHaveURL(new RegExp(`#compare\\.${b}-p5686$`));
  // слева — игрок сайта; справа выбранный, и его нет в списке слева
  const left = main(page).getByRole('button', { name: /^Игрок слева: KHARKIV$/ });
  await expect(main(page).getByRole('button', { name: `Игрок справа: ${d.PL[b.slice(1)]}` })).toBeVisible();
  await left.click();
  const lopts = main(page).getByRole('listbox', { name: 'Игрок слева' }).getByRole('option');
  await expect(lopts.first()).toBeVisible();
  await expect(lopts.and(page.locator(`[data-code="${b}"]`))).toHaveCount(0);
  await main(page).getByRole('searchbox', { name: 'Найти игрока' }).fill(d.PL[a.slice(1)]!);
  // код игрока однозначен (ник может быть частью другого ника)
  await lopts.and(page.locator(`[data-code="${a}"]`)).click();
  await expect(page).toHaveURL(new RegExp(`#compare\\.${a}\\.${b}-p5686$`));
  await expect(page.locator('#sub')).toHaveText(`${d.PL[a.slice(1)]} и ${d.PL[b.slice(1)]}: все игры imafia и fiim, без фильтров`);
  await expect(who(page)).toContainText('KHARKIV');
  // «Скопировать ссылку» даёт адрес с обоими (кнопка на мобильном — в меню)
  if (!mobile) {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`#compare\\.${a}\\.${b}-p5686$`));
  }
  // прямая ссылка открывает ту же пару
  const p2 = await page.context().newPage();
  await p2.goto(page.url());
  await expect(p2.getByText(d.PL[a.slice(1)]!, { exact: true }).first()).toBeVisible();
  await expect(p2).toHaveURL(page.url());
  await p2.close();
  // ⇄ меняет местами, игрок сайта тот же
  await main(page).getByRole('button', { name: 'Поменять местами' }).click();
  await expect(page).toHaveURL(new RegExp(`#compare\\.${b}\\.${a}-p5686$`));
  // другая вкладка — снова статистика игрока сайта
  await (await menuLink(page, mobile, 'Соперники')).click();
  await expect(page).toHaveURL(/#rivals-p5686$/);
  await expect(who(page)).toContainText('KHARKIV');
  await expect(page.locator('#sub')).toHaveText(/^KHARKIV:/);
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
  const nick = (await opt.innerText())
    .split('\n')
    .find((s) => s.trim())!
    .replace(/\s+fiim$/, '')
    .trim();
  await search.fill(nick);
  await page
    .getByRole('option', { name: new RegExp(nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
    .first()
    .click();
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
