// Скриншоты всех вкладок для проверки «вид не изменился» (перенос CSS и т. п.). Не тесты и не эталоны в git.
//
//   node scripts/screens.mjs shoot <папка> [--url http://localhost:8788] [--only 390-dark]
//   node scripts/screens.mjs diff <папка-до> <папка-после> [--out <папка-разниц>]
//
// shoot: посетитель (+ владелец, если есть OWNER_PASSWORD или .dev.vars — как scripts/smoke.mjs), 1280 и 390 px,
//   светлая и тёмная тема (тема сайта следует системной: prefers-color-scheme), полная высота страницы.
//   Стабильность: шрифт свой (app/src/styles/fonts.css, с того же сервера), ждём /api/nickmap и шрифты, анимации выключены,
//   отрисовка без GPU/LCD-сглаживания. Два прогона подряд на одной сборке дают 0 различий (изредка
//   owner-390-*-picker: другая прокрутка бокового меню под поповером).
//   Сервер должен уже работать (npm run dev). Перед съёмкой — свежий `npm run build`, но не во время неё.
// diff: попиксельно (pixelmatch), разный размер картинки — тоже отличие; разницы пишутся в --out
//   (по умолчанию <папка-после>/_diff). Код выхода 1, если есть отличия или файлы не совпадают по списку.
//   Если в meta.json разные данные (updated, число игр) — предупреждение: отличия могут быть из-за данных.
import { mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const [cmd, ...rest] = process.argv.slice(2);
const flag = (n) => {
  const i = rest.indexOf(n);
  if (i < 0) return undefined;
  const v = rest[i + 1];
  rest.splice(i, 2);
  return v;
};

if (cmd === 'shoot') await shoot();
else if (cmd === 'diff') await diff();
else {
  console.error(
    'использование:\n  node scripts/screens.mjs shoot <папка> [--url URL] [--only 390-dark]\n  node scripts/screens.mjs diff <до> <после> [--out папка]',
  );
  process.exit(2);
}

async function ownerPassword() {
  if (process.env.OWNER_PASSWORD) return process.env.OWNER_PASSWORD;
  try {
    return (await readFile('.dev.vars', 'utf8')).match(/^OWNER_PASSWORD=(.*)$/m)?.[1]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

async function shoot() {
  const { chromium } = await import('@playwright/test');
  const BASE = (flag('--url') || process.env.E2E_URL || `http://localhost:${process.env.DEV_PORT || 8788}`).replace(/\/$/, '');
  const only = flag('--only');
  const out = rest[0];
  if (!out) throw new Error('не указана папка для скриншотов');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const D = await (await fetch(BASE + '/data.json')).json();
  const V = await (await fetch(BASE + '/videos.json')).json().catch(() => null);
  // Отпечаток сборки: index.html ссылается на ассеты с хэшами — другая сборка даёт другой отпечаток.
  const build = createHash('sha256')
    .update(await (await fetch(BASE + '/')).text())
    .digest('hex')
    .slice(0, 12);
  const meta = { url: BASE, build, updated: D.updated, games: D.G.length, videoGames: V ? Object.keys(V.G).length : null, owner: false };
  // список для «Подготовки к игре»: 10 самых частых игроков последних 300 игр (зависит только от данных)
  const cnt = new Map();
  for (const g of D.G.slice(-300)) for (const p of g[6]) if (p[0] > 0) cnt.set(p[0], (cnt.get(p[0]) ?? 0) + 1);
  const fcList = [...cnt]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 10)
    .map(([u], i) => `${i + 1}. ${D.PL[u]}`)
    .join('\n');

  const pw = await ownerPassword();
  const roles = pw ? ['visitor', 'owner'] : ['visitor'];
  if (!pw) console.log('владелец пропущен: нет OWNER_PASSWORD и .dev.vars');
  // Детерминированная отрисовка текста и цвета: без GPU, LCD-сглаживания и хинтинга, sRGB.
  const browser = await chromium.launch({
    args: [
      '--disable-gpu',
      '--disable-gpu-rasterization',
      '--disable-lcd-text',
      '--font-render-hinting=none',
      '--force-color-profile=srgb',
      '--disable-partial-raster',
      '--num-raster-threads=1',
      '--disable-font-subpixel-positioning',
    ],
  });
  const problems = [];
  let n = 0;
  try {
    for (const role of roles)
      for (const width of [1280, 390])
        for (const scheme of ['light', 'dark']) {
          const combo = `${width}-${scheme}`;
          if (only && only !== combo) continue;
          const ctx = await browser.newContext({
            viewport: { width, height: width > 900 ? 800 : 844 },
            deviceScaleFactor: 1,
            colorScheme: scheme,
            reducedMotion: 'reduce',
            locale: 'ru-RU',
            timezoneId: 'Europe/Kyiv',
            baseURL: BASE,
          });
          if (role === 'owner') {
            const r = await ctx.request.post('/api/login', { data: { password: pw } });
            if (!r.ok()) throw new Error(`вход владельца не удался: ${r.status()}`);
            meta.owner = true;
          }
          // ничего не записывать и не спрашивать платный API
          await ctx.route('**/api/ask', (r) => r.fulfill({ status: 503, json: { error: 'screens' } }));
          await ctx.route('**/api/nickmap', (r) => (r.request().method() === 'GET' ? r.continue() : r.fulfill({ json: { ok: true } })));
          const page = await ctx.newPage();
          const errs = [];
          page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
          page.on('pageerror', (e) => errs.push(e.message));
          const mobile = width <= 900;
          const prefix = `${role}-${combo}-`;
          const snap = async (name) => {
            // расчёт в Web Worker'е закончен (components/Busy.tsx: data-busy, пока идёт)
            await page.waitForFunction(() => !document.querySelector('[data-busy]'));
            // «Видео с играми»: речи карточка грузит, когда подходит к экрану, — пройти по всем и дождаться загрузки
            await page.evaluate(async () => {
              const busy = [...document.querySelectorAll('main article[aria-busy]')];
              for (const a of busy) {
                a.scrollIntoView();
                await new Promise((r) => setTimeout(r, 30));
              }
              if (busy.length) scrollTo(0, 0);
            });
            await page.waitForFunction(() => !document.querySelector('main article[aria-busy]'));
            await settle(page);
            await page.screenshot({ path: join(out, prefix + name + '.png'), fullPage: true, animations: 'disabled', caret: 'hide' });
            n++;
          };
          // Полная загрузка страницы. Ждём и /api/nickmap: правки ников приходят после data.json и
          // пересчитывают цифры — снимок до них отличался бы от снимка после.
          const load = async (url) => {
            await page.goto('about:blank');
            const nm = page.waitForResponse((r) => r.url().endsWith('/api/nickmap') && r.request().method() === 'GET');
            await page.goto(url);
            await nm;
            await ready(page);
          };
          const open = (hash) => load(BASE + '/#' + hash);

          const tabs = ['overview', 'first-night', 'rivals', 'compare', 'seats', 'games', 'viz', 'videos', 'club', 'evening'];
          if (mobile) tabs.push('settings');
          if (role === 'owner') tabs.push('year', 'forecast', 'nicks', 'ask');
          for (const t of tabs) {
            await open(t);
            // «Карточка вечера»: дождаться картинки вечера
            if (t === 'evening') await page.waitForFunction(() => [...document.images].every((i) => i.complete));
            await snap(t);
          }
          // разбор первой игры из «Видео»
          await open('videos');
          const an = page
            .getByRole('main')
            .getByRole('link', { name: /Разбор игры/ })
            .first();
          if (await an.count()) {
            await load(BASE + '/' + (await an.getAttribute('href')));
            await page.getByRole('heading', { level: 2, name: 'Ход игры' }).waitFor();
            await snap('analysis');
          }
          // сравнение с первым предложенным игроком
          await open('compare');
          await page.getByRole('main').getByRole('button', { name: 'Второй игрок' }).click();
          await page.getByRole('main').getByRole('listbox', { name: 'Второй игрок' }).getByRole('option').first().click();
          await page.getByRole('button', { name: 'Поменять местами' }).waitFor();
          await snap('compare-pair');
          // выбор игрока (поповер)
          await open('overview');
          if (mobile) await page.getByRole('button', { name: 'Открыть меню' }).click();
          await page.getByRole('button', { name: /всего/, includeHidden: true }).click();
          await page.getByRole('searchbox', { name: 'Найти игрока' }).waitFor();
          await snap('picker');
          if (mobile) {
            await open('overview');
            await page.getByRole('button', { name: 'Открыть меню' }).click();
            await page.getByRole('link', { name: 'Соперники' }).waitFor();
            await snap('menu');
          }
          if (role === 'visitor') {
            await open('overview');
            if (mobile) await page.getByRole('button', { name: 'Открыть меню' }).click();
            await page.getByRole('button', { name: 'Войти' }).click();
            await page.getByRole('dialog', { name: 'Вход' }).waitFor();
            await snap('login');
          } else {
            await open('forecast');
            await page.getByRole('textbox', { name: 'Кто сегодня играет' }).fill(fcList);
            await page.getByRole('button', { name: 'Составить прогноз' }).click();
            await page.getByRole('heading', { level: 2, name: 'Прогноз: кто какое место займёт' }).waitFor();
            // прогноз считается в воркере; прокрутка к результату — через 60 мс после ответа: дождаться её, потом наверх
            await page.waitForFunction(() => !document.querySelector('[data-busy]'));
            await page.waitForTimeout(300);
            // плавная прокрутка к результату (длинная на 390 px) — дождаться, пока она остановится
            for (let y = -1, i = 0; i < 40; i++) {
              const ny = await page.evaluate(() => scrollY);
              if (ny === y) break;
              y = ny;
              await page.waitForTimeout(150);
            }
            await page.evaluate(() => scrollTo(0, 0));
            await snap('forecast-result');
          }
          if (errs.length) problems.push(`${prefix}: ошибки консоли: ${[...new Set(errs)].join(' | ')}`);
          await ctx.close();
          console.log(`${role} ${combo}: готово`);
        }
  } finally {
    await browser.close();
  }
  const build2 = createHash('sha256')
    .update(await (await fetch(BASE + '/')).text())
    .digest('hex')
    .slice(0, 12);
  if (build2 !== build) problems.push(`сборка сменилась во время съёмки (${build} → ${build2}) — снимите заново`);
  await writeFile(join(out, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`${n} скриншотов в ${resolve(out)} (данные на ${meta.updated}, игр ${meta.games})`);
  for (const p of problems) console.log('ВНИМАНИЕ ' + p);
}

/** Данные загружены, раздел нарисован, расчёты в воркерах (data-busy) закончены. */
async function ready(page) {
  await page.waitForFunction(() => {
    const t = document.body.innerText;
    return (
      !!document.querySelector('h1') &&
      !document.querySelector('[data-busy]') &&
      !/Загружаю данные…|Проверяю доступ…|Завантажую дані…|Перевіряю доступ…/.test(t)
    );
  });
}

/** Шрифты, картинки, отсутствие наведения, стабильная высота страницы. */
async function settle(page) {
  await page.evaluate(async () => {
    // Все подмножества шрифта (fonts.css режет их по unicode-range, браузер грузит лениво) — сразу, иначе
    // текст, дорисованный позже, может сняться запасным шрифтом.
    await document.fonts.ready;
    await Promise.all([...document.fonts].filter((f) => f.status !== 'loaded').map((f) => f.load().catch(() => {})));
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((i) => !i.complete)
        .map(
          (i) =>
            new Promise((r) => {
              i.onload = i.onerror = r;
            }),
        ),
    );
  });
  await page.waitForLoadState('networkidle').catch(() => {});
  // Страховка: раскладка с нуля (display:none на <body>), фокус и прокрутка возвращаются на место. Нестабильность
  // в опытах это не убирало — помогли ожидание /api/nickmap и (во времена Google Fonts) отдача шрифтов из памяти.
  await page.evaluate(() => {
    const f = document.activeElement;
    const y = scrollY;
    document.body.style.display = 'none';
    void document.body.offsetHeight;
    document.body.style.display = '';
    void document.body.offsetHeight;
    if (f instanceof HTMLElement && f !== document.body) f.focus({ preventScroll: true });
    scrollTo(0, y);
  });
  let h = -1;
  for (let i = 0; i < 20; i++) {
    const nh = await page.evaluate(() => document.documentElement.scrollHeight);
    if (nh === h) break;
    h = nh;
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function diff() {
  const { PNG } = await import('pngjs');
  const { default: pixelmatch } = await import('pixelmatch');
  const outFlag = flag('--out');
  const [a, b] = rest;
  if (!a || !b) throw new Error('нужны две папки: до и после');
  const out = outFlag || join(b, '_diff');
  await rm(out, { recursive: true, force: true });
  const ls = async (d) => (await readdir(d)).filter((f) => f.endsWith('.png')).sort();
  const A = await ls(a),
    B = await ls(b);
  const ma = JSON.parse(await readFile(join(a, 'meta.json'), 'utf8').catch(() => '{}'));
  const mb = JSON.parse(await readFile(join(b, 'meta.json'), 'utf8').catch(() => '{}'));
  if (ma.build !== mb.build) console.log(`внимание: разные сборки сайта (${ma.build} → ${mb.build}) — так и должно быть, если менялся код`);
  if (ma.updated !== mb.updated || ma.games !== mb.games || ma.videoGames !== mb.videoGames)
    console.log(
      `ВНИМАНИЕ: разные данные (до: ${ma.updated}, ${ma.games} игр, видео ${ma.videoGames}; после: ${mb.updated}, ${mb.games} игр, видео ${mb.videoGames}) — отличия могут быть из-за данных`,
    );
  let bad = 0;
  for (const f of A.filter((f) => !B.includes(f))) {
    console.log(`нет в «после»: ${f}`);
    bad++;
  }
  for (const f of B.filter((f) => !A.includes(f))) {
    console.log(`нет в «до»:    ${f}`);
    bad++;
  }
  let same = 0;
  for (const f of A.filter((f) => B.includes(f))) {
    const pa = PNG.sync.read(await readFile(join(a, f)));
    const pb = PNG.sync.read(await readFile(join(b, f)));
    if (pa.width !== pb.width || pa.height !== pb.height) {
      console.log(`РАЗМЕР  ${f}: ${pa.width}×${pa.height} → ${pb.width}×${pb.height}`);
      bad++;
      continue;
    }
    const d = new PNG({ width: pa.width, height: pa.height });
    const px = pixelmatch(pa.data, pb.data, d.data, pa.width, pa.height, { threshold: 0 });
    if (px) {
      await mkdir(out, { recursive: true });
      await writeFile(join(out, f), PNG.sync.write(d));
      console.log(`ПИКСЕЛИ ${f}: ${px} (${((px / (pa.width * pa.height)) * 100).toFixed(3)}%) → ${join(out, f)}`);
      bad++;
    } else same++;
  }
  console.log(`\nсовпало: ${same}, различий: ${bad}`);
  process.exit(bad ? 1 : 0);
}
