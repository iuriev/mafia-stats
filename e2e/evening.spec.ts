// «Карточка вечера»: ссылка /e/<дата>[/uk] — og-теги вечера для Telegram, страница открывает раздел; картинки на месте.
import { test, expect, main, siteData } from './fixtures';

test('/e/<дата>/uk: og-теги вечера, картинка отдаётся, страница переходит на #evening.<дата>', async ({ page, request }) => {
  const d = await siteData(request);
  const last = d.G.filter((g) => g[1] === 'i')
    .map((g) => g[4])
    .sort()
    .at(-1)!;
  const html = await (await request.get(`/e/${last}/uk`)).text();
  const img = html.match(/<meta property="og:image" content="([^"]+)">/)![1]!;
  expect(img).toMatch(new RegExp(`/og/evening/${last}-uk\\.png$`));
  expect(html).toMatch(/<meta property="og:title" content="Вечір \d\d\.\d\d\.\d{4} · Cappuccino Mafia Club">/);
  const png = await request.get(new URL(img).pathname);
  expect(png.status()).toBe(200);
  expect(png.headers()['content-type']).toBe('image/png');

  await page.goto(`/e/${last}/uk`);
  const dd = last.split('-').reverse().join('.');
  await expect(main(page).getByRole('heading', { level: 2, name: `Вечер ${dd}` })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/#evening\\.${last}-p5686$`));
  const card = main(page).getByRole('img', { name: `Карточка вечера ${dd}` });
  await expect(card).toBeVisible();
  expect(await card.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200);
});
