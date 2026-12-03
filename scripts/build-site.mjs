// Собирает сайт в dist/: страница, приватный код (отдаётся только владельцу через функцию),
// данные и служебные файлы Cloudflare Pages.
import { mkdir, copyFile, writeFile, rm, cp, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildData } from './build-data.mjs';
import { bestSegments, speechesFor } from './videos/lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(resolve(dist, 'private'), { recursive: true });
await copyFile(resolve(root, 'site/index.html'), resolve(dist, 'index.html'));
await cp(resolve(root, 'site/static'), dist, { recursive: true }); // иконки, превью для ссылок, манифест
await copyFile(resolve(root, 'site/private.js'), resolve(dist, 'private/app.js'));
const r = await buildData({ out: 'dist/data.json' });
// База речей по видео — только владельцу: /private/* наружу не отдаётся, читает /api/videos.
const vids = await buildVideos();

// Функции запускаются только для страницы и /api — статика (data.json) отдаётся напрямую.
await writeFile(resolve(dist, '_routes.json'), JSON.stringify({ version: 1, include: ['/', '/index.html', '/private/*', '/api/*'], exclude: [] }, null, 2));
await writeFile(resolve(dist, '.assetsignore'), '_routes.json\n');
await writeFile(resolve(dist, '_headers'), '/data.json\n  Cache-Control: public, max-age=300\n');
console.log(`dist/ готов: ${r.games} игр (imafia ${r.imafia}, fiim ${r.fiim}, дублей ${r.dups}); видео ${vids.videos}, игр с видео ${vids.games}, с речами ${vids.speeches}, с разбором ${vids.analysis}`);

/** dist/private/videos.json: { V: {videoId: [название, дата, встраивание 1|0]}, G: {gameId: [videoId, начало, конец, речи, разбор]} }. */
async function buildVideos() {
  const read = async (f, def) => {
    let txt;
    try { txt = await readFile(resolve(root, f), 'utf8'); } catch { return def; } // файла нет — раздел пустой
    return JSON.parse(txt); // битый файл — сборка падает, а не выкладывает пустой раздел
  };
  const { videos = {} } = await read('data/videos.json', {});
  const sp = await read('data/speeches.json', {});
  const an = await read('data/analysis.json', {});
  const V = {}, G = {};
  for (const [gid, seg] of bestSegments(videos)) {
    const v = videos[seg.v];
    V[seg.v] = [v.title, v.date, v.embed === false ? 0 : 1];
    const a = an[gid]?.v === seg.v && an[gid]?.a === seg.a ? an[gid] : null; // разбор по тому же отрезку видео
    const s = speechesFor(sp[gid], seg);
    G[gid] = [seg.v, seg.a, seg.b, s, a && { sum: a.sum, key: a.key, tl: a.tl, pl: a.pl }, (s && sp[gid].end) || ''];
  }
  await writeFile(resolve(dist, 'private/videos.json'), JSON.stringify({ V, G }));
  return { videos: Object.keys(V).length, games: Object.keys(G).length, speeches: Object.values(G).filter((g) => g[3]).length, analysis: Object.values(G).filter((g) => g[4]).length };
}
