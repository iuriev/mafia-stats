// База видео игр для сайта (публичная): dist/videos.json.
// { V: {videoId: [название, дата, встраивание 1|0]}, G: {gameId: [videoId, начало, конец, речи, разбор, финал]} }.
// Запуск отдельно (например, чтобы обновить базу у запущенного `npm run dev`): node scripts/build-videos.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bestSegments, speechesFor } from './videos/lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function buildVideos({ out = 'dist/videos.json' } = {}) {
  const read = async (f, def) => {
    let txt;
    try {
      txt = await readFile(resolve(root, f), 'utf8');
    } catch {
      return def;
    } // файла нет — раздел пустой
    return JSON.parse(txt); // битый файл — сборка падает, а не выкладывает пустой раздел
  };
  const { videos = {} } = await read('data/videos.json', {});
  const sp = await read('data/speeches.json', {});
  const an = await read('data/analysis.json', {});
  const V = {},
    G = {};
  for (const [gid, seg] of bestSegments(videos)) {
    const v = videos[seg.v];
    V[seg.v] = [v.title, v.date, v.embed === false ? 0 : 1];
    const a = an[gid]?.v === seg.v && an[gid]?.a === seg.a ? an[gid] : null; // разбор по тому же отрезку видео
    const s = speechesFor(sp[gid], seg);
    G[gid] = [seg.v, seg.a, seg.b, s, a && { sum: a.sum, key: a.key, tl: a.tl, pl: a.pl }, (s && sp[gid].end) || ''];
  }
  const file = resolve(root, out);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ V, G }));
  return {
    videos: Object.keys(V).length,
    games: Object.keys(G).length,
    speeches: Object.values(G).filter((g) => g[3]).length,
    analysis: Object.values(G).filter((g) => g[4]).length,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await buildVideos();
  console.log(`dist/videos.json: видео ${r.videos}, игр с видео ${r.games}, с речами ${r.speeches}, с разбором ${r.analysis}`);
}
