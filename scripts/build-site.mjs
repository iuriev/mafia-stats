// Собирает сайт в dist/: интерфейс (Vite: app/ → dist/, приватные чанки → dist/private/, статика из site/static),
// данные, база видео (публичная: речи и разборы видны всем) и служебные файлы Cloudflare.
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { buildData } from './build-data.mjs';
import { buildVideos } from './build-videos.mjs';
import { versionData } from './data-version.mjs';
import { buildEveningCards } from './og-evening.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
await rm(dist, { recursive: true, force: true });
await build({ configFile: resolve(root, 'vite.config.ts'), logLevel: 'warn' });
await mkdir(resolve(dist, 'private'), { recursive: true });
const r = await buildData({ out: 'dist/data.json' });
// База видео (речи, разборы) — публичная, как data.json.
const vids = await buildVideos({ out: 'dist/videos.json' });
// Копии данных с хэшем содержимого в dist/assets/ и их адреса в index.html (кэш посетителя — см. data-version.mjs).
// /data.json и /videos.json остаются для скриптов (smoke, e2e, screens), vite dev и внешних ссылок.
const ver = await versionData(dist);
// Карточки вечеров для превью ссылок /e/<дата> в Telegram: dist/og/evening/ (картинки ru/uk и подписи og).
const og = await buildEveningCards({ dist });

// Функции запускаются только для страницы и /api — статика (data.json, videos.json) отдаётся напрямую.
await writeFile(
  resolve(dist, '_routes.json'),
  JSON.stringify({ version: 1, include: ['/', '/index.html', '/e/*', '/private/*', '/api/*'], exclude: [] }, null, 2),
);
await writeFile(resolve(dist, '.assetsignore'), '_routes.json\n');
// /assets/* — имена с хэшем содержимого (vendor, чанки вкладок, CSS, копии data/videos): браузер держит их год без перепроверки;
// после деплоя меняются только имена изменившихся файлов. /private/* отдаёт Worker с private, no-store.
await writeFile(
  resolve(dist, '_headers'),
  '/data.json\n  Cache-Control: public, max-age=300\n/videos.json\n  Cache-Control: public, max-age=300\n' +
    '/og/*\n  Cache-Control: public, max-age=300\n' +
    // Версия данных: открытая вкладка спрашивает её при возврате и раз в 5 минут — всегда сверять с сервером.
    '/version.json\n  Cache-Control: no-cache\n' +
    '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n',
);
console.log(
  `dist/ готов: ${r.games} игр (imafia ${r.imafia}, fiim ${r.fiim}, emotion ${r.emotion}, дублей ${r.dups}); видео ${vids.videos}, игр с видео ${vids.games}, с речами ${vids.speeches}, с разбором ${vids.analysis}; ${ver.data}, ${ver.videos}, ${ver.vlist}; карточек вечеров ${og.n} (нарисовано ${og.made})`,
);
