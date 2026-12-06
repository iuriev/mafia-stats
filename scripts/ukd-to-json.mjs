// Переносит словарь UKD из site/index.html в app/src/i18n/uk.json (ключ — русская фраза).
// Слияние, а не перезапись: ключи, добавленные в uk.json вручную (целые фразы React-интерфейса,
// склонения _one/_few/_many/_other), сохраняются; значения из UKD обновляются.
// Запуск: node scripts/ukd-to-json.mjs   (нужен, пока жив site/index.html)
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(resolve(root, 'site/index.html'), 'utf8');
const i = html.indexOf('const UKD=') + 'const UKD='.length;
const j = html.indexOf(';\nlet LANG=');
if (i < 10 || j < i) throw new Error('UKD не найден в site/index.html');
const UKD = JSON.parse(html.slice(i, j));
// Фразы только приватных разделов не кладутся в публичный uk.json (он попадает в публичный бандл):
// они в app/src/private/uk.json и app/src/private/ask/uk.json, список — app/src/private/ukd-private.json.
let PRIV = [];
try { PRIV = JSON.parse(await readFile(resolve(root, 'app/src/private/ukd-private.json'), 'utf8')); } catch { /* нет списка */ }
for (const k of PRIV) delete UKD[k];

const out = resolve(root, 'app/src/i18n/uk.json');
let cur = {};
try { cur = JSON.parse(await readFile(out, 'utf8')); } catch { /* файла ещё нет */ }
const merged = { ...cur, ...UKD };
for (const k of PRIV) delete merged[k];
const sorted = Object.fromEntries(Object.keys(merged).sort((a, b) => a.localeCompare(b, 'ru')).map((k) => [k, merged[k]]));
await writeFile(out, JSON.stringify(sorted, null, 1) + '\n');
console.log(`uk.json: ${Object.keys(UKD).length} фраз из UKD, всего ${Object.keys(sorted).length} (своих ${Object.keys(sorted).length - Object.keys(UKD).length})`);
