// Проверка собранного dist/ без браузера:
//  • в index.html осталась метка флага владельца (её подменяет сервер);
//  • приватные чанки собраны в dist/private/; база видео — публичная dist/videos.json;
//  • ни один файл вне dist/private/ (кроме data.json и его копии) не содержит маркеров приватного кода;
//  • версии данных (scripts/data-version.mjs): index.html ссылается на dist/assets/{data,videos}-<хэш>.json, хэш совпадает
//    с содержимым, копии совпадают с /data.json и /videos.json, других копий нет, preload data — тот же адрес,
//    dist/version.json = window.__DATA__ (по нему открытая вкладка узнаёт, что данные обновились);
//  • видео по частям: лёгкий список dist/assets/vlist-<хэш>.json (__DATA__.vlist) не больше VLIST_GZIP_LIMIT, каждый файл
//    игры из списка есть в dist/assets/v/, хэш = содержимое = [речи, разбор] из /videos.json, лишних файлов нет;
//  • у каждого вечера imafia есть карточка: dist/og/evening/<дата>-{ru,uk}.png и <дата>.json;
//  • все локальные <script src>/<link href> из index.html есть в dist/;
//  • размер того, что посетитель качает на старте (index.html → скрипты, modulepreload, стили и их статические
//    импорты), в gzip не больше START_GZIP_LIMIT;
//  • шрифт свой: нет ссылок на Google Fonts, предзагрузка woff2 (плагин preload-font) — на те же файлы, что в CSS;
//  • карта предзагрузки вкладок (плагин preload-tab в vite.config.ts) ссылается на существующие публичные файлы;
//  • классы приватных CSS Modules (app/src/private/**/*.module.css) есть в dist/private/*.css и нет в dist/assets/*.css.
// Запуск: npm run build && node scripts/check-site.mjs
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

// Строки, которые встречаются только в приватном коде. Дополнять по мере переноса приватных разделов.
// forecast_sim_worker — подпись Web Worker'а прогноза (app/src/private/forecast/simCompute.ts SIM_MARKER).
const PRIVATE_MARKERS = [
  'run_analysis',
  'Тёмные лошадки',
  'Сопоставление ников',
  'сидел на {{slot}}-м слоте',
  'игровой вечер в клубе',
  'forecast_sim_worker',
  'Весь год по играм',
];

const DIST = 'dist';
let ok = true;
const fail = (msg) => {
  ok = false;
  console.error('FAIL ' + msg);
};
const pass = (msg) => console.log('ок   ' + msg);

const html = await readFile(join(DIST, 'index.html'), 'utf8');
if (html.includes('window.__OWNER__=/*@@OWNER@@*/false')) pass('метка флага владельца на месте');
else fail('в dist/index.html нет window.__OWNER__=/*@@OWNER@@*/false — сервер не сможет отметить владельца');

const files = (await readdir(DIST, { recursive: true, withFileTypes: true }))
  .filter((e) => e.isFile())
  .map((e) => relative(DIST, join(e.parentPath, e.name)).split(sep).join('/'));

const privJs = files.filter((f) => f.startsWith('private/') && f.endsWith('.js'));
if (privJs.length) pass(`приватные чанки: ${files.filter((f) => f.startsWith('private/')).join(', ')}`);
else fail('в dist/private/ нет ни одного .js — приватный код не отделился');

// Web Worker прогноза собирается отдельной сборкой Vite (worker в vite.config.ts) — он тоже должен лечь в private/.
const simWorker = [];
for (const f of files.filter((f) => /\.worker-[\w-]+\.js$/.test(f)))
  if ((await readFile(join(DIST, f), 'utf8')).includes('forecast_sim_worker')) simWorker.push(f);
if (simWorker.length === 1 && simWorker[0].startsWith('private/')) pass(`воркер прогноза приватный: ${simWorker[0]}`);
else fail(`воркер прогноза должен быть один и в dist/private/, найдено: ${simWorker.join(', ') || 'ничего'}`);

if (files.includes('videos.json') && !files.includes('private/videos.json')) pass('база видео публичная: dist/videos.json');
else fail('нет dist/videos.json (или осталась старая dist/private/videos.json)');

// Карточки вечеров (scripts/og-evening.mjs): у каждого вечера imafia — картинки ru/uk и подписи og.
{
  const data = JSON.parse(await readFile(join(DIST, 'data.json'), 'utf8'));
  const dates = [...new Set(data.G.filter((g) => g[1] === 'i').map((g) => g[4]))];
  // у вечера с двумя столами есть и <дата>-1.*, <дата>-2.* — у каждого стола своя карточка
  const ids = [...dates, ...files.filter((f) => /^og\/evening\/\d{4}-\d{2}-\d{2}-\d\.json$/.test(f)).map((f) => f.slice(11, -5))];
  const need = ids.flatMap((d) => [`og/evening/${d}-ru.png`, `og/evening/${d}-uk.png`, `og/evening/${d}.json`]);
  const miss = need.filter((f) => !files.includes(f));
  if (dates.length && !miss.length) pass(`карточки вечеров: ${dates.length} вечеров, ${ids.length - dates.length} карточек столов × (ru, uk, подписи)`);
  else fail(`карточки вечеров: нет ${miss.slice(0, 5).join(', ') || 'ни одного вечера imafia'}${miss.length > 5 ? ` и ещё ${miss.length - 5}` : ''}`);
}

const TEXT = /\.(html|js|mjs|css|json|webmanifest|txt|svg|map)$|^_|^\.assetsignore$/;
let leaks = 0;
for (const f of files) {
  if (f.startsWith('private/') || f === 'data.json' || /^assets\/data-[0-9a-f]{10}\.json$/.test(f) || !TEXT.test(f.split('/').pop())) continue;
  const txt = await readFile(join(DIST, f), 'utf8');
  for (const m of PRIVATE_MARKERS)
    if (txt.includes(m)) {
      leaks++;
      fail(`приватный код в публичном файле ${f} (маркер «${m}»)`);
    }
}
if (!leaks) pass(`маркеров приватного кода вне private/ нет (${PRIVATE_MARKERS.length} маркеров)`);

const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:)?\/\//.test(u));
const missing = refs.filter((u) => !files.includes(u.replace(/^\//, '').split(/[?#]/)[0]));
if (missing.length) fail(`в dist/ нет файлов из index.html: ${missing.join(', ')}`);
else pass(`все ${refs.length} локальных ссылок index.html есть в dist/`);

// ── Версии данных ──
// Хэш — как dataHash в scripts/data-version.mjs (sha256, 10 hex), считается здесь заново, а не импортируется.
const dv = html.match(/<script>window\.__DATA__=(\{[^<]*\})<\/script>/);
if (!dv) fail('в index.html нет window.__DATA__ (scripts/data-version.mjs)');
else {
  const urls = JSON.parse(dv[1]);
  const copies = files.filter((f) => /^assets\/(data|videos)-[0-9a-f]{10}\.json$/.test(f));
  const bad = [];
  for (const name of ['data', 'videos']) {
    const u = urls[name] ?? '';
    const m = /^\/(assets\/(?:data|videos)-([0-9a-f]{10})\.json)$/.exec(u);
    if (!m || !u.includes(`/${name}-`) || !files.includes(m[1])) {
      bad.push(`${name}: нет файла ${u}`);
      continue;
    }
    const buf = await readFile(join(DIST, m[1]));
    if (createHash('sha256').update(buf).digest('hex').slice(0, 10) !== m[2]) bad.push(`${name}: хэш ${m[2]} не совпадает с содержимым`);
    if (!buf.equals(await readFile(join(DIST, `${name}.json`)))) bad.push(`${name}: ${m[1]} отличается от ${name}.json`);
  }
  if (copies.length !== 2) bad.push(`в dist/assets/ ${copies.length} копий данных вместо 2: ${copies.join(', ')}`);
  const preload = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="fetch" crossorigin>/g)].map((m) => m[1]);
  if (preload.length !== 1 || preload[0] !== urls.data) bad.push(`preload data: ${preload.join(', ') || 'нет'} вместо ${urls.data}`);
  if (html.indexOf(dv[0]) > html.search(/<link[^>]*rel="stylesheet"/)) bad.push('window.__DATA__ стоит после стилей');
  const ver = files.includes('version.json') ? await readFile(join(DIST, 'version.json'), 'utf8') : '';
  if (ver !== dv[1]) bad.push(`version.json ${ver ? 'не совпадает с' : 'нет, а нужен как'} window.__DATA__`);
  if (bad.length) fail(`версии данных: ${bad.join('; ')}`);
  else pass(`версии данных: ${urls.data}, ${urls.videos} — хэш = содержимое = /data.json, /videos.json; preload data`);
  await checkVideoParts(urls.vlist);
}

/** Лёгкий список видео и файлы игр (scripts/data-version.mjs splitVideos) против полной базы dist/videos.json. */
async function checkVideoParts(u = '') {
  // Порог: список на 2026-12-06 — 148 игр, ~5 КБ gzip; хватит на ~1000 игр. Растёт — смотреть, что попало в список.
  const VLIST_GZIP_LIMIT = 40 * 1024;
  const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
  const m = /^\/(assets\/vlist-([0-9a-f]{10})\.json)$/.exec(u);
  const lists = files.filter((f) => /^assets\/vlist-/.test(f));
  if (!m || !files.includes(m[1])) return fail(`видео по частям: нет списка ${u || '(__DATA__.vlist пуст)'}`);
  const bad = [];
  if (lists.length !== 1) bad.push(`списков в dist/assets/ ${lists.length} вместо 1`);
  const buf = await readFile(join(DIST, m[1]));
  if (sha(buf) !== m[2]) bad.push(`хэш списка ${m[2]} не совпадает с содержимым`);
  const gz = gzipSync(buf).length;
  if (gz > VLIST_GZIP_LIMIT) bad.push(`список ${(gz / 1024).toFixed(1)} КБ gzip > ${VLIST_GZIP_LIMIT / 1024} КБ`);
  const list = JSON.parse(buf.toString());
  const full = JSON.parse(await readFile(join(DIST, 'videos.json'), 'utf8'));
  if (JSON.stringify(list.V) !== JSON.stringify(full.V)) bad.push('ролики в списке и в /videos.json разные');
  const want = new Set();
  for (const [gid, f] of Object.entries(full.G)) {
    const e = list.G[gid];
    if (!e) {
      bad.push(`${gid}: нет в списке`);
      continue;
    }
    if (JSON.stringify([...e.slice(0, 3), e[5]]) !== JSON.stringify([...f.slice(0, 3), f[5]]) || e[3] !== (f[3] ? 1 : 0) || e[4] !== (f[4] ? 1 : 0))
      bad.push(`${gid}: в списке не то, что в /videos.json`);
    if (!f[3] && !f[4]) {
      if (e[6]) bad.push(`${gid}: файл игры без речей и разбора`);
      continue;
    }
    const name = `assets/v/${gid}-${e[6]}.json`;
    want.add(name);
    if (!files.includes(name)) {
      bad.push(`${gid}: нет файла ${name}`);
      continue;
    }
    const gb = await readFile(join(DIST, name));
    if (sha(gb) !== e[6]) bad.push(`${name}: хэш не совпадает с содержимым`);
    else if (gb.toString() !== JSON.stringify([f[3] ?? null, f[4] ?? null])) bad.push(`${name}: не совпадает с игрой в /videos.json`);
  }
  if (Object.keys(list.G).length !== Object.keys(full.G).length) bad.push('в списке лишние игры');
  const extra = files.filter((f) => f.startsWith('assets/v/') && !want.has(f));
  if (extra.length) bad.push(`лишние файлы игр: ${extra.slice(0, 5).join(', ')}`);
  if (bad.length) fail(`видео по частям: ${bad.slice(0, 10).join('; ')}`);
  else pass(`видео по частям: ${u} — ${(gz / 1024).toFixed(1)} КБ gzip (≤ ${VLIST_GZIP_LIMIT / 1024}), ${want.size} файлов игр = /videos.json`);
}

// ── Размер старта у посетителя ──
// Порог: фактически после оптимизации бандла (2026-12-06: главный index 13.0 + vendor 83.1 + rolldown-runtime 0.4
// + index.css 4.1 = 100.6 КБ gzip) плюс ~10%. Чанк открытой вкладки и украинский словарь сюда не входят (их грузит
// скрипт предзагрузки по адресу и языку). Превышение — повод посмотреть, что попало в главный чанк, а не поднять порог.
const START_GZIP_LIMIT = 110 * 1024;
/** Статические импорты чанка: import{…}from"./x.js" и import"./x.js" (но не динамические import("./x.js")). */
const staticImports = (js) => [...js.matchAll(/\bimport\s*(?:[\w$*{}\s,]+?\s*from\s*)?["'](\.{1,2}\/[^"']+\.js)["']/g)].map((m) => m[1]);
const start = new Set();
const walk = async (f) => {
  if (start.has(f) || !files.includes(f)) return;
  start.add(f);
  if (!f.endsWith('.js')) return;
  const js = await readFile(join(DIST, f), 'utf8');
  for (const i of staticImports(js)) await walk(join(f, '..', i).split(sep).join('/'));
};
const startRefs = [...html.matchAll(/<(script|link)\b([^>]*)>/g)]
  .filter(([, tag, attrs]) => tag === 'script' || /\brel="(?:stylesheet|modulepreload)"/.test(attrs))
  .map(([, , attrs]) => attrs.match(/\b(?:src|href)="\/([^"]+)"/)?.[1])
  .filter(Boolean);
for (const f of startRefs) await walk(f);
let gz = 0;
const sizes = [];
for (const f of start) {
  const n = gzipSync(await readFile(join(DIST, f)), { level: 9 }).length;
  gz += n;
  sizes.push(`${f} ${(n / 1024).toFixed(1)}`);
}
const kb = (n) => (n / 1024).toFixed(1) + ' КБ';
if (![...start].some((f) => /^assets\/vendor-[\w-]+\.js$/.test(f))) fail('на старте нет vendor-чанка (codeSplitting в vite.config.ts)');
if ([...start].some((f) => f.startsWith('private/'))) fail(`на старте у посетителя приватный файл: ${[...start].join(', ')}`);
if (gz > START_GZIP_LIMIT) fail(`старт у посетителя ${kb(gz)} gzip > порога ${kb(START_GZIP_LIMIT)}: ${sizes.join(', ')}`);
else pass(`старт у посетителя ${kb(gz)} gzip ≤ ${kb(START_GZIP_LIMIT)} (${sizes.join(', ')})`);

// ── Шрифт ──
// Свой Manrope (app/src/styles/fonts.css): никаких обращений к Google Fonts; <link rel="preload" as="font"> (плагин
// preload-font) — на woff2 из dist/assets/, на которые ссылается CSS. Порог старта шрифт не включает: woff2 уже сжат,
// gzip его не уменьшает, и он не блокирует отрисовку (font-display: swap), хотя на медленной сети делит канал с JS
// (замер Fast 3G: FCP +~120 мс, зато текст сразу в Manrope, CLS 0.13 → 0.01) — его размер печатается отдельно
// (кириллица + латиница — около 39 КБ, столько же раньше отдавал Google).
{
  const google = [];
  for (const f of files.filter((f) => !f.startsWith('private/') && /\.(html|js|css)$/.test(f)))
    if (/fonts\.(googleapis|gstatic)\.com/.test(await readFile(join(DIST, f), 'utf8'))) google.push(f);
  const pubCss = (await Promise.all(files.filter((f) => /^assets\/.*\.css$/.test(f)).map((f) => readFile(join(DIST, f), 'utf8')))).join('\n');
  const fonts = [...html.matchAll(/<link rel="preload" href="\/([^"]+)" as="font" type="font\/woff2" crossorigin>/g)].map((m) => m[1]);
  const bad = fonts.filter((f) => !files.includes(f) || !pubCss.includes('url(/' + f + ')'));
  if (google.length) fail(`ссылки на Google Fonts: ${google.join(', ')}`);
  else if (fonts.length !== 2) fail(`в index.html ${fonts.length} предзагрузок шрифта вместо 2 (кириллица и латиница, плагин preload-font)`);
  else if (bad.length) fail(`предзагрузка шрифта не совпадает с файлом из CSS: ${bad.join(', ')}`);
  else {
    const sz = await Promise.all(fonts.map(async (f) => `${f} ${kb((await readFile(join(DIST, f))).length)}`));
    pass(`шрифт свой, без Google Fonts; предзагрузка: ${sz.join(', ')}`);
  }
}

// ── Карта предзагрузки вкладок ──
const pre = html.match(/var m=(\{.*?\});try\{/);
if (!pre) fail('в index.html нет карты предзагрузки вкладок (плагин preload-tab)');
else {
  const map = JSON.parse(pre[1]);
  const urls = Object.values(map).flat();
  const bad = urls.filter((u) => !u.startsWith('/assets/') || !files.includes(u.slice(1)));
  if (!map.overview?.length || !map.$uk?.length) fail('в карте предзагрузки нет «Обзора» или украинского словаря');
  else if (bad.length) fail(`карта предзагрузки ссылается на несуществующие или непубличные файлы: ${bad.join(', ')}`);
  else pass(`карта предзагрузки: ${Object.keys(map).length - 1} вкладок + $uk, ${new Set(urls).size} файлов`);
}

// ── Приватный CSS ──
// Имена классов — как scopedName в vite.config.ts (сборка): '_' + sha256('<путь от app/src>:<класс>') → base64url без -_, 6 символов.
// Положительный контроль: те же имена обязаны найтись в dist/private/*.css — иначе формула разошлась с vite.config.ts.
const SRC = 'app/src';
const privCss = (await readdir(join(SRC, 'private'), { recursive: true }))
  .filter((f) => f.endsWith('.module.css'))
  .map((f) => `private/${f.split(sep).join('/')}`);
const hashed = [];
for (const rel of privCss) {
  const css = (await readFile(join(SRC, rel), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const local of new Set([...css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1])))
    hashed.push(
      '_' +
        createHash('sha256')
          .update(rel + ':' + local)
          .digest('base64url')
          .replace(/[-_]/g, '')
          .slice(0, 6),
    );
}
const readAll = async (pred) => (await Promise.all(files.filter(pred).map((f) => readFile(join(DIST, f), 'utf8')))).join('\n');
const privOut = await readAll((f) => f.startsWith('private/') && f.endsWith('.css'));
const pubOut = await readAll((f) => f.startsWith('assets/') && f.endsWith('.css'));
const has = (txt, c) => new RegExp(`\\.${c}(?![\\w-])`).test(txt);
const missingPriv = hashed.filter((c) => !has(privOut, c));
const leaked = hashed.filter((c) => has(pubOut, c));
if (!hashed.length) fail('не нашёл классов в app/src/private/**/*.module.css');
else if (missingPriv.length)
  fail(`классы приватного CSS не найдены в dist/private/*.css (${missingPriv.length} из ${hashed.length}) — формула имён разошлась с vite.config.ts`);
else if (leaked.length) fail(`приватный CSS попал в dist/assets/*.css: ${leaked.length} классов (${leaked.slice(0, 5).join(', ')})`);
else pass(`приватный CSS только в dist/private/ (${hashed.length} классов из ${privCss.length} файлов)`);

process.exit(ok ? 0 : 1);
