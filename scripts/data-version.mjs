// Версии данных для кэша посетителя: копии dist/data.json и dist/videos.json с хэшем содержимого в имени
// (dist/assets/data-<хэш>.json, dist/assets/videos-<хэш>.json) — под заголовком /assets/* immutable из _headers браузер
// держит их без перепроверки. Адреса вшиваются в dist/index.html (window.__DATA__), а index.html сервер отдаёт
// с no-store — после деплоя с новыми данными следующий вход сразу берёт новый адрес; пока данные те же, имя то же.
// Для data ещё <link rel="preload" as="fetch" crossorigin>: начинает качаться параллельно с JS (fetch в stores/data.ts
// по тому же адресу и с теми же mode/credentials забирает этот ответ). videos (2+ МБ) грузится только по требованию.
// Повторный вызов (scripts/check-data-cache.mjs) удаляет прежние копии и заменяет вставку в index.html.
import { createHash } from 'node:crypto';
import { copyFile, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Хэш содержимого для имени файла: sha256, первые 10 hex-символов (check-site.mjs считает так же). */
export const dataHash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);

const OWNER = '<script>window.__OWNER__=/*@@OWNER@@*/false</script>';
const BLOCK = /\n<script>window\.__DATA__=[^<]*<\/script>\n<link rel="preload" href="[^"]*" as="fetch" crossorigin>/;

/** Положить копии с хэшем и вписать адреса в index.html. Возвращает { data, videos } — адреса от корня сайта. */
export async function versionData(dist) {
  const assets = join(dist, 'assets');
  for (const f of await readdir(assets)) if (/^(data|videos)-[0-9a-f]{10}\.json$/.test(f)) await rm(join(assets, f));
  const urls = {};
  for (const name of ['data', 'videos']) {
    const file = `${name}-${dataHash(await readFile(join(dist, `${name}.json`)))}.json`;
    await copyFile(join(dist, `${name}.json`), join(assets, file));
    urls[name] = `/assets/${file}`;
  }
  const block = `\n<script>window.__DATA__=${JSON.stringify(urls)}</script>\n<link rel="preload" href="${urls.data}" as="fetch" crossorigin>`;
  const path = join(dist, 'index.html');
  let html = (await readFile(path, 'utf8')).replace(BLOCK, '');
  // Сразу за флагом владельца, до стилей (инлайн-скрипт после <link rel="stylesheet"> ждал бы загрузки CSS).
  if (html.split(OWNER).length !== 2) throw new Error('data-version: в dist/index.html нет ровно одного флага владельца');
  html = html.replace(OWNER, OWNER + block);
  await writeFile(path, html);
  return urls;
}
