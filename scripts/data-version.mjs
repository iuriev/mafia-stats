// Версии данных для кэша посетителя: копии dist/data.json и dist/videos.json с хэшем содержимого в имени
// (dist/assets/data-<хэш>.json, dist/assets/videos-<хэш>.json) — под заголовком /assets/* immutable из _headers браузер
// держит их без перепроверки. Адреса вшиваются в dist/index.html (window.__DATA__), а index.html сервер отдаёт
// с no-store — после деплоя с новыми данными следующий вход сразу берёт новый адрес; пока данные те же, имя то же.
// Для data ещё <link rel="preload" as="fetch" crossorigin>: начинает качаться параллельно с JS (fetch в stores/data.ts
// по тому же адресу и с теми же mode/credentials забирает этот ответ). videos (2+ МБ) грузится только по требованию.
// Видео ещё делится на части (splitVideos): лёгкий список dist/assets/vlist-<хэш>.json (адрес — __DATA__.vlist) и файлы игр
// dist/assets/v/<id игры>-<хэш>.json с речами и разбором (хэш каждого — в списке). Посетитель «Видео с играми» качает список
// и файлы только тех игр, что видит; полную базу — только «Спросить» и запасной путь (stores/videos.ts).
// dist/version.json — те же адреса для проверки «на сайте новые данные» у открытой вкладки.
// Повторный вызов (scripts/check-data-cache.mjs) удаляет прежние копии и заменяет вставку в index.html.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Хэш содержимого для имени файла: sha256, первые 10 hex-символов (check-site.mjs считает так же). */
export const dataHash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);

const OWNER = '<script>window.__OWNER__=/*@@OWNER@@*/false</script>';
const BLOCK = /\n<script>window\.__DATA__=[^<]*<\/script>\n<link rel="preload" href="[^"]*" as="fetch" crossorigin>/;

/** Полная база видео { V, G } → лёгкий список (игра: [ролик, начало, конец, речи 1|0, разбор 1|0, финал, хэш файла или ''])
 *  и файлы игр { '<id>-<хэш>.json': '[речи, разбор]' }. Тот же формат читает app/src/lib/stats/videos.ts (VideoEntry). */
export function splitVideos({ V = {}, G = {} }) {
  const list = { V, G: {} };
  const files = {};
  for (const [gid, [vid, a, b, sp, an, fin]] of Object.entries(G)) {
    if (!/^[\w.-]+$/.test(gid)) throw new Error(`data-version: id игры «${gid}» не годится для имени файла`);
    let h = '';
    if (sp || an) {
      const body = JSON.stringify([sp ?? null, an ?? null]);
      h = dataHash(body);
      files[`${gid}-${h}.json`] = body;
    }
    list.G[gid] = [vid, a, b, sp ? 1 : 0, an ? 1 : 0, fin, h];
  }
  return { list: JSON.stringify(list), files };
}

/** Положить копии с хэшем, список и файлы игр, вписать адреса в index.html. Возвращает { data, videos, vlist } — адреса от корня сайта. */
export async function versionData(dist) {
  const assets = join(dist, 'assets');
  for (const f of await readdir(assets)) if (/^(data|videos|vlist)-[0-9a-f]{10}\.json$/.test(f)) await rm(join(assets, f));
  await rm(join(assets, 'v'), { recursive: true, force: true });
  const urls = {};
  for (const name of ['data', 'videos']) {
    const file = `${name}-${dataHash(await readFile(join(dist, `${name}.json`)))}.json`;
    await copyFile(join(dist, `${name}.json`), join(assets, file));
    urls[name] = `/assets/${file}`;
  }
  const { list, files } = splitVideos(JSON.parse(await readFile(join(dist, 'videos.json'), 'utf8')));
  await mkdir(join(assets, 'v'));
  for (const [f, body] of Object.entries(files)) await writeFile(join(assets, 'v', f), body);
  urls.vlist = `/assets/vlist-${dataHash(list)}.json`;
  await writeFile(join(dist, urls.vlist), list);
  const block = `\n<script>window.__DATA__=${JSON.stringify(urls)}</script>\n<link rel="preload" href="${urls.data}" as="fetch" crossorigin>`;
  const path = join(dist, 'index.html');
  let html = (await readFile(path, 'utf8')).replace(BLOCK, '');
  // Сразу за флагом владельца, до стилей (инлайн-скрипт после <link rel="stylesheet"> ждал бы загрузки CSS).
  if (html.split(OWNER).length !== 2) throw new Error('data-version: в dist/index.html нет ровно одного флага владельца');
  html = html.replace(OWNER, OWNER + block);
  await writeFile(path, html);
  // Те же адреса — отдельным маленьким файлом: открытая вкладка сверяет его со своими (components/UpdateBanner.tsx)
  // и предлагает обновиться, когда данные на сайте новее. Отдаётся с no-cache (_headers в build-site.mjs).
  await writeFile(join(dist, 'version.json'), JSON.stringify(urls));
  return urls;
}
