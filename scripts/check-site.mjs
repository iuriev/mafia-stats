// Проверка собранного dist/ без браузера:
//  • в index.html осталась метка флага владельца (её подменяет сервер);
//  • приватные чанки собраны в dist/private/; база видео — публичная dist/videos.json;
//  • ни один файл вне dist/private/ (кроме data.json) не содержит маркеров приватного кода;
//  • все локальные <script src>/<link href> из index.html есть в dist/.
// Запуск: npm run build && node scripts/check-site.mjs
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

// Строки, которые встречаются только в приватном коде. Дополнять по мере переноса приватных разделов.
const PRIVATE_MARKERS = ['run_analysis', 'Тёмные лошадки', 'Сопоставление ников', 'сидел на {{slot}}-м слоте'];

const DIST = 'dist';
let ok = true;
const fail = (msg) => { ok = false; console.error('FAIL ' + msg); };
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

if (files.includes('videos.json') && !files.includes('private/videos.json')) pass('база видео публичная: dist/videos.json');
else fail('нет dist/videos.json (или осталась старая dist/private/videos.json)');

const TEXT = /\.(html|js|mjs|css|json|webmanifest|txt|svg|map)$|^_|^\.assetsignore$/;
let leaks = 0;
for (const f of files) {
  if (f.startsWith('private/') || f === 'data.json' || !TEXT.test(f.split('/').pop())) continue;
  const txt = await readFile(join(DIST, f), 'utf8');
  for (const m of PRIVATE_MARKERS) if (txt.includes(m)) { leaks++; fail(`приватный код в публичном файле ${f} (маркер «${m}»)`); }
}
if (!leaks) pass(`маркеров приватного кода вне private/ нет (${PRIVATE_MARKERS.length} маркеров)`);

const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:)?\/\//.test(u));
const missing = refs.filter((u) => !files.includes(u.replace(/^\//, '').split(/[?#]/)[0]));
if (missing.length) fail(`в dist/ нет файлов из index.html: ${missing.join(', ')}`);
else pass(`все ${refs.length} локальных ссылок index.html есть в dist/`);

process.exit(ok ? 0 : 1);
