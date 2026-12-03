// Проверка работающего сайта: публичная часть, закрытость приватной, вход, данные.
// Запуск: node scripts/smoke.mjs [адрес]   (по умолчанию http://localhost:8788 — `npm run dev`)
// Пароль берётся из OWNER_PASSWORD или .dev.vars; без пароля проверки входа пропускаются.
import { readFile } from 'node:fs/promises';

const BASE = (process.argv[2] || 'http://localhost:8788').replace(/\/$/, '');
let password = process.env.OWNER_PASSWORD;
if (!password) { try { password = (await readFile('.dev.vars', 'utf8')).match(/^OWNER_PASSWORD=(.*)$/m)?.[1]?.trim(); } catch {} }

let fails = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'ок  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) fails++; };
const get = (p, opt = {}) => fetch(BASE + p, { redirect: 'manual', ...opt });

const anon = await (await get('/')).text();
check('главная открывается', anon.includes('<title>'));
check('посетитель не получает приватный код', !anon.includes('function forecast()'));
check('посетитель не владелец', anon.includes('const SRV_OWNER=false'));
check('/private/app.js закрыт', (await get('/private/app.js')).status === 404);
check('/api/ask без входа закрыт', (await get('/api/ask', { method: 'POST', body: '{}' })).status === 401);
check('/api/nickmap PUT без входа закрыт', (await get('/api/nickmap', { method: 'PUT', body: '{"ov":{}}' })).status === 401);
const d = await (await get('/data.json')).json().catch(() => null);
check('data.json загружается', !!d && Array.isArray(d.G) && d.G.length > 1000, d ? `${d.G.length} игр, данные на ${d.updated}` : '');
check('неверный пароль отклонён', (await get('/api/login', { method: 'POST', body: '{"password":"definitely-wrong"}' })).status === 401);

if (!password) {
  console.log('пропуск: проверки входа (нет OWNER_PASSWORD и .dev.vars)');
} else {
  const r = await get('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  check('вход по паролю', r.status === 200 && cookie.startsWith('ms_owner='));
  const own = await (await get('/', { headers: { cookie } })).text();
  check('владелец получает приватный код', own.includes('function forecast()') && own.includes('const SRV_OWNER=true'));
  check('сессия владельца', (await (await get('/api/session', { headers: { cookie } })).json()).owner === true);
}
console.log(fails ? `\n${fails} проверок не прошло` : '\nвсё в порядке');
process.exit(fails ? 1 : 0);
