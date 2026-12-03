// Проверка собранной страницы без браузера: скрипт приложения должен компилироваться
// и в варианте для посетителя (без приватного кода), и для владельца (код вставлен).
// Запуск: npm run build && node scripts/check-site.mjs
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const html = await readFile('dist/index.html', 'utf8');
const priv = await readFile('dist/private/app.js', 'utf8');
const m = html.match(/<script>\n([\s\S]*?)<\/script>/);
if (!m) { console.error('В dist/index.html не найден скрипт приложения'); process.exit(1); }
if (!m[1].includes('/*@@PRIVATE@@*/') || !m[1].includes('/*@@OWNER@@*/false')) {
  console.error('Пропали метки /*@@PRIVATE@@*/ или /*@@OWNER@@*/false — сервер не сможет вставить приватный код');
  process.exit(1);
}
let ok = true;
for (const [name, code] of [
  ['посетитель', m[1]],
  ['владелец', m[1].replace('/*@@PRIVATE@@*/', () => priv).replace('/*@@OWNER@@*/false', 'true')],
]) {
  try { new Script(code, { filename: `index.html (${name})` }); console.log(`синтаксис (${name}): ок`); }
  catch (e) { ok = false; console.error(`синтаксис (${name}): ${e.message}`); }
}
if (html.includes('function forecast()')) { ok = false; console.error('Приватный код попал в публичную страницу (function forecast)'); }
process.exit(ok ? 0 : 1);
