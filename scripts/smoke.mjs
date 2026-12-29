// Проверка работающего сайта: публичная часть, закрытость приватной, вход, данные.
// Запуск: node scripts/smoke.mjs [адрес]   (по умолчанию http://localhost:8788 — `npm run dev`; другой порт — DEV_PORT)
// Пароль берётся из OWNER_PASSWORD или .dev.vars; без пароля проверки входа пропускаются.
import { readFile } from 'node:fs/promises';

const BASE = (process.argv[2] || `http://localhost:${process.env.DEV_PORT || 8788}`).replace(/\/$/, '');
let password = process.env.OWNER_PASSWORD;
if (!password) {
  try {
    password = (await readFile('.dev.vars', 'utf8')).match(/^OWNER_PASSWORD=(.*)$/m)?.[1]?.trim();
  } catch {}
}

let fails = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'ок  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) fails++;
};
const get = (p, opt = {}) => fetch(BASE + p, { redirect: 'manual', ...opt });

const anon = await (await get('/')).text();
// Имя приватного JS-чанка берётся из публичного скрипта страницы (там список чанков для import()).
let privChunk = null,
  pubJs = '';
for (const src of anon.matchAll(/<script\b[^>]*\bsrc="(\/[^"]+\.js)"/g)) {
  const js = await (await get(src[1])).text();
  pubJs += js;
  privChunk ??= js.match(/private\/[\w.-]+\.js/)?.[0] ?? null;
}
check('главная открывается', anon.includes('<title>'));
check('посетитель не получает приватный код', !anon.includes('run_analysis') && !pubJs.includes('run_analysis'));
check('посетитель не владелец', anon.includes('window.__OWNER__=false'));
check('публичный скрипт ссылается на приватный чанк', !!privChunk, privChunk || '');
if (privChunk) check(`/${privChunk} закрыт для посетителя`, (await get('/' + privChunk)).status === 404);
check('/api/ask без входа закрыт', (await get('/api/ask', { method: 'POST', body: '{}' })).status === 401);
check('/api/nickmap PUT без входа закрыт', (await get('/api/nickmap', { method: 'PUT', body: '{"ov":{}}' })).status === 401);
const d = await (await get('/data.json')).json().catch(() => null);
check('data.json загружается', !!d && Array.isArray(d.G) && d.G.length > 1000, d ? `${d.G.length} игр, данные на ${d.updated}` : '');
const vr = await get('/videos.json');
const vj = vr.ok ? await vr.json().catch(() => null) : null;
check(
  '/videos.json отдаётся посетителю',
  !!vj && typeof vj.G === 'object' && typeof vj.V === 'object',
  vj ? `${Object.keys(vj.G).length} игр с видео` : String(vr.status),
);
// Кэш данных (scripts/data-version.mjs): страница не кэшируется, копии данных с хэшем — immutable и совпадают с /data.json.
const pageCc = (await get('/')).headers.get('cache-control') || '';
check('главная не кэшируется надолго', /no-store|no-cache|max-age=0\b/.test(pageCc) && !/immutable/.test(pageCc), pageCc || 'нет заголовка');
const ver = JSON.parse(anon.match(/<script>window\.__DATA__=(\{[^<]*\})<\/script>/)?.[1] ?? 'null');
check('главная ссылается на версии данных', !!ver?.data && !!ver?.videos, ver ? `${ver.data}, ${ver.videos}` : 'нет window.__DATA__');
if (ver?.data && ver?.videos) {
  for (const [name, path, ref] of [
    ['data', ver.data, d],
    ['videos', ver.videos, vj],
  ]) {
    const r = await get(path);
    const cc = r.headers.get('cache-control') || '';
    const body = r.ok ? await r.json().catch(() => null) : null;
    check(`${path} — immutable`, r.ok && /immutable/.test(cc) && /max-age=31536000/.test(cc), `${r.status}, ${cc || 'нет заголовка'}`);
    check(`${path} совпадает с /${name}.json`, !!body && JSON.stringify(body) === JSON.stringify(ref));
  }
}
// Видео по частям: лёгкий список (__DATA__.vlist) и файл одной игры с речами и разбором — immutable, как в /videos.json.
const vl = ver?.vlist ? await get(ver.vlist) : null;
const list = vl?.ok ? await vl.json().catch(() => null) : null;
check(
  'список видео отдаётся и immutable',
  !!list && /immutable/.test(vl.headers.get('cache-control') || '') && Object.keys(list.G).length === Object.keys(vj?.G ?? {}).length,
  list ? `${ver.vlist}, ${Object.keys(list.G).length} игр` : `${ver?.vlist ?? 'нет __DATA__.vlist'} ${vl?.status ?? ''}`,
);
const one = list && Object.entries(list.G).find(([, e]) => e[3] && e[4]);
if (one) {
  const [gid, e] = one;
  const r = await get(`/assets/v/${gid}-${e[6]}.json`);
  const body = r.ok ? await r.json().catch(() => null) : null;
  check(
    `файл игры /assets/v/${gid}-${e[6]}.json — immutable и совпадает с /videos.json`,
    /immutable/.test(r.headers.get('cache-control') || '') && JSON.stringify(body) === JSON.stringify(vj.G[gid].slice(3, 5)),
    String(r.status),
  );
}
// Ошибки JS посетителей (functions/api/err.js): валидный отчёт — 204, мусор и чужой сайт — 4xx, чтение — только владельцу.
const errPost = (body, origin = BASE) => get('/api/err', { method: 'POST', body, headers: { origin, 'content-type': 'text/plain' } });
const errOk = JSON.stringify({
  message: 'smoke: проверка /api/err',
  stack: '',
  url: BASE + '/',
  ver: 'smoke',
  ua: 'smoke',
  t: new Date().toISOString(),
  owner: false,
});
check('POST /api/err — валидный отчёт принят (204)', (await errPost(errOk)).status === 204);
const junk = (await errPost('not json')).status;
check('POST /api/err — мусор отклонён (4xx)', junk >= 400 && junk < 500, String(junk));
check('POST /api/err — чужой сайт отклонён (403)', (await errPost(errOk, 'https://evil.example')).status === 403);
check('GET /api/err без входа закрыт', (await get('/api/err')).status === 401);
check('неверный пароль отклонён', (await get('/api/login', { method: 'POST', body: '{"password":"definitely-wrong"}' })).status === 401);

if (!password) {
  console.log('пропуск: проверки входа (нет OWNER_PASSWORD и .dev.vars)');
} else {
  const r = await get('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  check('вход по паролю', r.status === 200 && cookie.startsWith('ms_owner='));
  const own = await (await get('/', { headers: { cookie } })).text();
  check('владелец отмечен на странице', own.includes('window.__OWNER__=true'));
  if (privChunk) {
    const pr = await get('/' + privChunk, { headers: { cookie } });
    const body = pr.status === 200 ? await pr.text() : '';
    check(`владелец получает /${privChunk}`, body.includes('run_analysis'), String(pr.status));
    check(
      'приватный чанк не кэшируется публично',
      /private/.test(pr.headers.get('cache-control') || '') && /no-store/.test(pr.headers.get('cache-control') || ''),
      pr.headers.get('cache-control') || 'нет заголовка',
    );
  }
  const el = await get('/api/err?n=5', { headers: { cookie } });
  const ej = el.ok ? await el.json().catch(() => null) : null;
  check('владелец читает /api/err', !!ej && Array.isArray(ej.errors), ej ? `записей: ${ej.total ?? 0}` : String(el.status));
  check('сессия владельца', (await (await get('/api/session', { headers: { cookie } })).json()).owner === true);
}
console.log(fails ? `\n${fails} проверок не прошло` : '\nвсё в порядке');
process.exit(fails ? 1 : 0);
