// «Карточка вечера»: ссылка /e/<дата>[/uk] — og-теги вечера для Telegram, страница открывает раздел; картинки на месте.
import type { APIRequestContext } from '@playwright/test';
import { test, expect, main, siteData } from './fixtures';

/** Последний вечер imafia с одним столом или с двумя (у него есть карточка <дата>-1). */
async function lastEvening(request: APIRequestContext, twoTables: boolean): Promise<string> {
  const d = await siteData(request);
  const dates = [...new Set(d.G.filter((g) => g[1] === 'i').map((g) => g[4]))].sort().reverse();
  for (const date of dates) {
    const res = await request.get(`/og/evening/${date}-1.json`);
    const has = res.ok() && !!res.headers()['content-type']?.includes('json');
    if (has === twoTables) return date;
  }
  throw new Error(`нет вечера: столов ${twoTables ? 'два' : 'один'}`);
}

// Оба вида вечера — всегда, а не «какой был последним»: иначе результат теста зависел бы от свежих данных.
for (const two of [false, true]) {
  test(`/e/<дата>/uk, столов: ${two ? 2 : 1} — og-теги вечера, картинка отдаётся, страница переходит на #evening.<дата>`, async ({ page, request }) => {
    const date = await lastEvening(request, two);
    const dd = date.split('-').reverse().join('.');
    const html = await (await request.get(`/e/${date}/uk`)).text();
    const img = html.match(/<meta property="og:image" content="([^"]+)">/)![1]!;
    expect(img).toMatch(new RegExp(`/og/evening/${date}-uk\\.png$`));
    // ссылка без стола у вечера с двумя столами — карточка первого
    expect(html).toContain(`<meta property="og:title" content="Вечір ${dd}${two ? ', стіл 1' : ''} · Cappuccino Mafia Club">`);
    const png = await request.get(new URL(img).pathname);
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toBe('image/png');

    await page.goto(`/e/${date}/uk`);
    await expect(main(page).getByRole('heading', { level: 2, name: `Вечер ${dd}` })).toBeVisible();
    // два стола — открывается стол выбранного игрока, его номер добавляется в адрес
    await expect(page).toHaveURL(new RegExp(`/#evening\\.${date}${two ? '-\\d' : ''}-p5686$`));
    const card = main(page).getByRole('img', { name: new RegExp(`^Карточка вечера ${dd}${two ? ', стол \\d' : ''}$`) });
    await expect(card).toBeVisible();
    expect(await card.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1080);
  });
}
