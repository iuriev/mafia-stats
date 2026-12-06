// Проверка кэша данных у посетителя в браузере, включая смену данных (scripts/data-version.mjs):
//  1. первый вход — data.json качается по адресу с хэшем; второй вход (новая вкладка того же браузера) — из кэша, 0 байт;
//  2. данные меняются: dist/data.json пересобирается с другой датой обновления (data/ не трогается) и заново версионируется —
//     как после ночного обновления и деплоя; следующий вход без перезагрузки берёт новый адрес и показывает новую дату,
//     а videos.json (не менялся) остаётся с тем же адресом и из кэша;
//  3. в конце dist возвращается к исходным данным (адреса должны совпасть с начальными — хэш стабилен).
// Нужен запущенный сервер, отдающий dist/ (npm run dev, :8788). Меняет dist/ на время проверки — не запускать
// параллельно с e2e/smoke. Запуск: npm run build && node scripts/check-data-cache.mjs [адрес]
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { buildData } from './build-data.mjs';
import { versionData } from './data-version.mjs';

const BASE = (process.argv[2] || 'http://localhost:8788').replace(/\/$/, '');
const DIST = resolve(import.meta.dirname, '../dist');
const TEST_DATE = '2099-12-31';

let fails = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'ок  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) fails++; };
const kb = (n) => (n / 1024).toFixed(1) + ' КБ';
const served = async () => JSON.parse((await (await fetch(BASE + '/')).text()).match(/window\.__DATA__=(\{[^<]*\})/)?.[1] ?? 'null');
/** Дождаться, пока сервер отдаёт страницу с нужной версией data и сам файл (wrangler dev подхватывает dist не мгновенно
 *  и не атомарно: страница может обновиться раньше файла — тогда клиент уйдёт на запасной /data.json). */
const waitServed = async (data) => {
  for (let i = 0; i < 60; i++) {
    if ((await served())?.data === data && (await fetch(BASE + data)).ok) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
};

/** Вход на «Видео с играми» (грузит и data, и videos): адреса из window.__DATA__, байты по сети, статус ответа data,
 *  были ли запросы к запасным /data.json и /videos.json, текст страницы. */
async function visit(ctx) {
  const page = await ctx.newPage();
  const paths = [];
  page.on('request', (r) => paths.push(new URL(r.url()).pathname));
  await page.goto(BASE + '/#videos');
  await page.getByRole('main').getByRole('link', { name: /Разбор игры/ }).first().waitFor({ timeout: 60_000 });
  const r = await page.evaluate(() => {
    const ver = window.__DATA__;
    const size = (u) => performance.getEntriesByName(new URL(u, location.href).href)[0]?.transferSize ?? -1;
    const all = performance.getEntriesByType('resource').filter((e) => e.name.startsWith(location.origin));
    const status = performance.getEntriesByName(new URL(ver.data, location.href).href)[0]?.responseStatus ?? 0;
    return { ver, data: size(ver.data), videos: size(ver.videos), status, total: all.reduce((a, e) => a + e.transferSize, 0), text: document.body.textContent };
  });
  await page.close();
  return { ...r, fallback: paths.some((p) => p === '/data.json' || p === '/videos.json') };
}

const start = await served();
if (!start?.data) {
  console.error(`${BASE}/ не отдаёт window.__DATA__ — сначала npm run build и npm run dev`);
  process.exit(1);
}
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const v1 = await visit(ctx);
  check('первый вход: data и videos качаются по адресам с хэшем', v1.status === 200 && v1.data > 0 && v1.videos > 0 && !v1.fallback, `data ${kb(v1.data)}, videos ${kb(v1.videos)}, всего ${kb(v1.total)}`);
  const v2 = await visit(ctx);
  check('второй вход: те же адреса, data и videos из кэша', v2.ver.data === v1.ver.data && v2.data === 0 && v2.videos === 0, `всего ${kb(v2.total)}`);

  await buildData({ out: 'dist/data.json', updated: TEST_DATE });
  const changed = await versionData(DIST);
  check('новые данные — новый адрес data, тот же адрес videos', changed.data !== v1.ver.data && changed.videos === v1.ver.videos, changed.data);
  check('сервер отдаёт страницу с новым адресом', await waitServed(changed.data));
  const v3 = await visit(ctx);
  check(
    'вход после смены данных: новый data скачан, videos из кэша',
    v3.ver.data === changed.data && v3.status === 200 && v3.data > 0 && v3.videos === 0 && !v3.fallback,
    `data ${kb(v3.data)}, всего ${kb(v3.total)}`,
  );
  check('на странице новая дата данных', v3.text.includes('31.12.2099') || v3.text.includes(TEST_DATE));
} finally {
  await browser.close();
  await buildData({ out: 'dist/data.json' });
  const back = await versionData(DIST);
  check('dist возвращён: адреса как в начале (хэш стабилен)', back.data === start.data && back.videos === start.videos, back.data);
}
console.log(fails ? `\n${fails} проверок не прошло` : '\nвсё в порядке');
process.exit(fails ? 1 : 0);
