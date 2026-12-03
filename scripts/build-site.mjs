// Собирает сайт в dist/: страница, приватный код (отдаётся только владельцу через функцию),
// данные и служебные файлы Cloudflare Pages.
import { mkdir, copyFile, writeFile, rm, cp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildData } from './build-data.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(resolve(dist, 'private'), { recursive: true });
await copyFile(resolve(root, 'site/index.html'), resolve(dist, 'index.html'));
await cp(resolve(root, 'site/static'), dist, { recursive: true }); // иконки, превью для ссылок, манифест
await copyFile(resolve(root, 'site/private.js'), resolve(dist, 'private/app.js'));
const r = await buildData({ out: 'dist/data.json' });
// Функции запускаются только для страницы и /api — статика (data.json) отдаётся напрямую.
await writeFile(resolve(dist, '_routes.json'), JSON.stringify({ version: 1, include: ['/', '/index.html', '/private/*', '/api/*'], exclude: [] }, null, 2));
await writeFile(resolve(dist, '.assetsignore'), '_routes.json\n');
await writeFile(resolve(dist, '_headers'), '/data.json\n  Cache-Control: public, max-age=300\n');
console.log(`dist/ готов: ${r.games} игр (imafia ${r.imafia}, fiim ${r.fiim}, дублей ${r.dups})`);
