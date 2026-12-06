// Собирает сайт в dist/: интерфейс (Vite: app/ → dist/, приватные чанки → dist/private/, статика из site/static),
// данные, база видео (публичная: речи и разборы видны всем) и служебные файлы Cloudflare.
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { buildData } from './build-data.mjs';
import { buildVideos } from './build-videos.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
await rm(dist, { recursive: true, force: true });
await build({ configFile: resolve(root, 'vite.config.ts'), logLevel: 'warn' });
await mkdir(resolve(dist, 'private'), { recursive: true });
const r = await buildData({ out: 'dist/data.json' });
// База видео (речи, разборы) — публичная, как data.json.
const vids = await buildVideos({ out: 'dist/videos.json' });

// Функции запускаются только для страницы и /api — статика (data.json, videos.json) отдаётся напрямую.
await writeFile(resolve(dist, '_routes.json'), JSON.stringify({ version: 1, include: ['/', '/index.html', '/private/*', '/api/*'], exclude: [] }, null, 2));
await writeFile(resolve(dist, '.assetsignore'), '_routes.json\n');
// /assets/* — имена с хэшем содержимого (vendor, чанки вкладок, CSS): браузер держит их год без перепроверки;
// после деплоя меняются только имена изменившихся файлов. /private/* отдаёт Worker с private, no-store.
await writeFile(
  resolve(dist, '_headers'),
  '/data.json\n  Cache-Control: public, max-age=300\n/videos.json\n  Cache-Control: public, max-age=300\n' +
    '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n',
);
console.log(`dist/ готов: ${r.games} игр (imafia ${r.imafia}, fiim ${r.fiim}, дублей ${r.dups}); видео ${vids.videos}, игр с видео ${vids.games}, с речами ${vids.speeches}, с разбором ${vids.analysis}`);

