// Проверка украинского перевода без браузера.
// Берёт все русские фразы из site/index.html и site/private.js, прогоняет через словарь UKD
// (тот же, что применяется на странице) и печатает те, где после перевода остались буквы,
// которых нет в украинском (ы, э, ё, ъ). Код выхода 1, если такие фразы есть.
// Запуск: node scripts/check-i18n.mjs
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const index = await readFile(resolve(root, 'site/index.html'), 'utf8');
const priv = await readFile(resolve(root, 'site/private.js'), 'utf8');

const i = index.indexOf('const UKD=') + 'const UKD='.length;
const j = index.indexOf(';\nlet LANG=');
const UKD = JSON.parse(index.slice(i, j));
const L1 = /^\p{L}/u, L2 = /\p{L}$/u;
const keys = Object.keys(UKD).sort((a, b) => b.length - a.length);
const rx = new RegExp(keys.map((k) => (L1.test(k) ? '(?<!\\p{L})' : '') + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (L2.test(k) ? '(?!\\p{L})' : '')).join('|'), 'gu');
const tr = (t) => t.replace(rx, (m) => UKD[m] ?? m);

// Не UI: словарь, таблица транслитерации, регулярки для разбора ников, подсказка для Claude.
const strip = (s) => s
  .slice(0, s.indexOf('const UKD=') >= 0 ? s.indexOf('const UKD=') : s.length)
  .replace(/<head>[\s\S]*?<\/head>/, '')                 // метатеги — не интерфейс
  .replace(/TL\(`[^`]*`\s*,/g, 'TL(').replace(/TL\('[^']*'\s*,/g, 'TL(') // TL('рус','укр') переведено в коде
  .replace(/description:'[^']*'/g, '')                     // описание инструмента для Claude
  .replace(/&#10;/g, '\n')
  .replace(/const TRL=\{[^}]*\}/, '')
  .replace(/const SYS=`[\s\S]*?`;/, '')
  .replace(/const TOCS=\[[\s\S]*?\];/, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const src = strip(index) + '\n' + strip(priv);
const RU_ONLY = /[ыэёъЫЭЁЪ]/;
const bad = new Set();
const rawLines = (index + '\n' + priv).split('\n');
const inTL = (t) => rawLines.some((l) => l.includes(t) && l.includes('TL('));
for (const part of src.split(/\$\{|[`'"<>{}]/)) {
  if (part.includes('\n') && !RU_ONLY.test(tr(part.trim()))) continue; // многострочный текст переводится целиком
  for (const line of part.split('\n')) {
    const t = line.trim();
    if (!/[А-Яа-яЁё]/.test(t) || t.length > 600) continue;
    if (/^(?:пані|пан|pani|pan)\|/.test(t) || /^[\\(\[]/.test(t)) continue; // регулярки
    if (RU_ONLY.test(tr(t)) && !inTL(t)) bad.add(t);
  }
}
if (bad.size) {
  console.log(`Без перевода (${bad.size}) — добавь фразы в словарь UKD в site/index.html:`);
  for (const t of bad) console.log('  ' + t.slice(0, 160));
  process.exit(1);
}
console.log(`Перевод в порядке: ${keys.length} фраз в словаре, непереведённых не найдено.`);
