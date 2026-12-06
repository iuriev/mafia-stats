// «Укр»: переключение языка, заголовки на украинском, в заголовках/кнопках/меню/оглавлении нет русских букв.
// Ники игроков не переводятся — они вырезаются из проверяемого текста (поддеревья data-notr и все ники из data.json).
import type { Page } from '@playwright/test';
import { test, expect, PUBLIC_TABS, openTab, title, main, waitReady, menuLink, allNicks } from './fixtures';

/** Текст заголовков, кнопок, ссылок меню, подписей полей и оглавления — без поддеревьев [data-notr]. */
async function uiText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sel = 'h1, h2, h3, button, nav a, label, [role="option"], option, th, summary';
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('[data-notr]') || el.closest('[hidden]')) continue;
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll('[data-notr]').forEach((n) => n.remove());
      const t = (c.textContent || '').trim();
      if (t) out.push(t);
    }
    return out;
  });
}

async function setUk(page: Page, mobile: boolean) {
  if (mobile) await (await menuLink(page, mobile, /^Настройки/)).click();
  await page.getByRole('group', { name: 'Язык интерфейса' }).getByRole('button', { name: 'Укр' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
}

test('переключение на «Укр» и обратно', async ({ page, mobile }) => {
  await openTab(page, PUBLIC_TABS[0]!);
  await setUk(page, mobile);
  if (mobile) {
    await expect(title(page)).toHaveText('Налаштування');
    await (await menuLink(page, mobile, 'Огляд')).click();
  }
  await expect(title(page)).toHaveText('Огляд');
  await expect(main(page).getByRole('heading', { level: 2, name: 'Відсоток перемог по ходу ігор' })).toBeVisible();
  // язык запоминается
  await page.reload();
  await expect(title(page)).toHaveText('Огляд');
  if (mobile) await (await menuLink(page, mobile, /^Налаштування/)).click();
  await page.getByRole('group', { name: 'Мова інтерфейсу' }).getByRole('button', { name: 'Рус' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  if (mobile) await (await menuLink(page, mobile, 'Обзор')).click();
  await expect(title(page)).toHaveText('Обзор');
});

test('все вкладки по-украински без ы/э/ё/ъ', async ({ page, mobile, request }) => {
  const nicks = await allNicks(request);
  await openTab(page, PUBLIC_TABS[0]!);
  await setUk(page, mobile);
  // «Розбір гри» — по ссылке из «Відео з іграми» (аргумент — id игры, его берём со страницы)
  await page.goto('/#videos');
  const an = main(page)
    .getByRole('link', { name: /Розбір гри/ })
    .first();
  await expect(an).toBeVisible();
  const anHash = ((await an.getAttribute('href')) ?? '').slice(1);
  const tabs = [
    ...PUBLIC_TABS.map((s) => ({ tab: s.tab, uk: s.uk })),
    { tab: anHash, uk: /^Розбір гри$/ },
    ...(mobile ? [{ tab: 'settings', uk: /^Налаштування$/ }] : []),
  ];
  const bad: string[] = [];
  for (const s of tabs) {
    await page.goto('/#' + s.tab);
    await expect(title(page)).toHaveText(s.uk);
    await waitReady(page);
    await expect(main(page).getByRole('heading').or(main(page).getByRole('link')).or(main(page).getByRole('group')).first()).toBeVisible();
    if (mobile) await page.getByRole('button', { name: 'Відкрити меню' }).click();
    for (let t of await uiText(page)) {
      const orig = t;
      for (const n of nicks) if (t.includes(n)) t = t.split(n).join(' ');
      if (/[ыэёъЫЭЁЪ]/.test(t)) bad.push(`${s.tab}: ${orig.slice(0, 120)}`);
    }
    if (mobile) await page.getByRole('button', { name: 'Закрити меню' }).click();
  }
  expect([...new Set(bad)], 'русские буквы в украинском интерфейсе').toEqual([]);
});

test('сохранённый «Укр»: первый отрисованный кадр уже украинский, без мигания русского', async ({ page }) => {
  // До загрузки страницы: язык в localStorage и запись текста #root при самой первой отрисовке.
  await page.addInitScript(() => {
    localStorage.setItem('mafLang', 'uk');
    const w = window as unknown as { __first?: string };
    new MutationObserver((_, mo) => {
      const t = document.getElementById('root')?.textContent?.trim();
      if (t) {
        w.__first = t;
        mo.disconnect();
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await page.goto('/#overview');
  await expect(title(page)).toHaveText('Огляд');
  const first = await page.evaluate(() => (window as unknown as { __first?: string }).__first ?? '');
  expect(first).toContain('Огляд');
  expect(first).not.toMatch(/Обзор|Загружаю|[ыэёъЫЭЁЪ]/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page).toHaveTitle(/статистика/);
  expect(await page.title()).not.toMatch(/Мафия/);
});
