// Сервер ошибок JS (functions/api/err.js) и маршрут в Worker, KV в памяти. Лежит здесь, а не в functions/,
// чтобы Pages Functions не сочли тест маршрутом. Запускается вместе с тестами интерфейса (vite.config.ts → test.include).
import { describe, expect, it } from 'vitest';
import { DAY_CAP, MAX_BODY, clean, onRequestGet, onRequestPost } from '../functions/api/err.js';
import * as worker from './index.js';

function memKV() {
  const m = new Map();
  return {
    m,
    puts: [],
    async get(k, type) {
      const v = m.get(k)?.value ?? null;
      return type === 'json' && v !== null ? JSON.parse(v) : v;
    },
    async put(k, value, opt) {
      this.puts.push({ k, opt });
      m.set(k, { value, opt });
    },
    async list({ prefix, cursor }) {
      const all = [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = Number(cursor || 0);
      const keys = all.slice(start, start + 2).map((name) => ({ name }));
      const end = start + 2 >= all.length;
      return { keys, list_complete: end, cursor: end ? undefined : String(start + 2) };
    },
  };
}

const URL0 = 'https://site.dev/api/err';
const report = {
  message: 'TypeError: x',
  stack: 'at f',
  url: 'https://site.dev/?tok=1#club',
  ver: 'index-a',
  ua: 'UA',
  t: '2026-12-06T10:00:00Z',
  owner: false,
  ip: '1.2.3.4',
};
const post = (body, headers = { Origin: 'https://site.dev' }) =>
  new Request(URL0, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers });

describe('POST /api/err', () => {
  it('валидный отчёт → 204, запись err:<время>:<хэш> на 30 дней, без лишних полей', async () => {
    const env = { NICKMAP: memKV() };
    const r = await onRequestPost({ request: post({ ...report, owner: true }), env, data: { owner: false } });
    expect(r.status).toBe(204);
    const keys = [...env.NICKMAP.m.keys()];
    const key = keys.find((k) => k.startsWith('err:'));
    expect(key).toMatch(/^err:\d{4}-\d\d-\d\dT[\d:.]+Z:[0-9a-f]{12}$/);
    const saved = JSON.parse(env.NICKMAP.m.get(key).value);
    expect(saved).toEqual({
      message: 'TypeError: x',
      stack: 'at f',
      url: 'https://site.dev/#club',
      ver: 'index-a',
      ua: 'UA',
      t: '2026-12-06T10:00:00Z',
      owner: false,
    });
    expect(env.NICKMAP.m.get(key).opt).toEqual({ expirationTtl: 30 * 86400 });
    expect(keys.some((k) => k === 'ov')).toBe(false);
  });

  it('та же ошибка в течение часа не пишется повторно', async () => {
    const env = { NICKMAP: memKV() };
    await onRequestPost({ request: post(report), env, data: {} });
    const n = env.NICKMAP.puts.length;
    expect((await onRequestPost({ request: post(report), env, data: {} })).status).toBe(204);
    expect(env.NICKMAP.puts.length).toBe(n);
    await onRequestPost({ request: post({ ...report, message: 'other' }), env });
    expect([...env.NICKMAP.m.keys()].filter((k) => k.startsWith('err:'))).toHaveLength(2);
  });

  it(`не больше ${DAY_CAP} новых записей в сутки`, async () => {
    const env = { NICKMAP: memKV() };
    env.NICKMAP.m.set('errc:' + new Date().toISOString().slice(0, 10), { value: String(DAY_CAP) });
    expect((await onRequestPost({ request: post(report), env, data: {} })).status).toBe(204);
    expect([...env.NICKMAP.m.keys()].some((k) => k.startsWith('err:'))).toBe(false);
  });

  it('чужой сайт или без Origin → 403; same-origin без Origin — можно', async () => {
    const env = { NICKMAP: memKV() };
    expect((await onRequestPost({ request: post(report, { Origin: 'https://evil.dev' }), env })).status).toBe(403);
    expect((await onRequestPost({ request: post(report, {}), env })).status).toBe(403);
    expect((await onRequestPost({ request: post(report, { 'Sec-Fetch-Site': 'same-origin' }), env })).status).toBe(204);
  });

  it('мусор: большое тело, не JSON, нет message → 4xx', async () => {
    const env = { NICKMAP: memKV() };
    expect((await onRequestPost({ request: post({ message: 'x'.repeat(MAX_BODY) }), env })).status).toBe(413);
    expect((await onRequestPost({ request: post('x', { Origin: 'https://site.dev', 'Content-Length': String(MAX_BODY + 1) }), env })).status).toBe(413);
    expect((await onRequestPost({ request: post('not json'), env, data: {} })).status).toBe(400);
    expect((await onRequestPost({ request: post({ stack: 'x' }), env })).status).toBe(400);
    expect((await onRequestPost({ request: post([1]), env, data: {} })).status).toBe(400);
    expect((await onRequestPost({ request: post({ message: '   ' }), env })).status).toBe(400);
    expect(env.NICKMAP.m.size).toBe(0);
  });

  it('без KV — 204 и ничего не делает', async () => {
    expect((await onRequestPost({ request: post(report), env: {}, data: {} })).status).toBe(204);
  });

  it('флаг владельца — по cookie на сервере, а не со слов клиента', async () => {
    const env = { NICKMAP: memKV() };
    await onRequestPost({ request: post(report), env, data: { owner: true } });
    const key = [...env.NICKMAP.m.keys()].find((k) => k.startsWith('err:'));
    expect(JSON.parse(env.NICKMAP.m.get(key).value).owner).toBe(true);
  });

  it('clean: типы и обрезка', () => {
    expect(clean(null)).toBeNull();
    expect(clean({ message: 5 })).toBeNull();
    const c = clean({ message: 'm', stack: 's'.repeat(5000), ua: 7 });
    expect(c).toMatchObject({ stack: 's'.repeat(2048), owner: false, ua: '', url: '' });
  });
});

describe('GET /api/err', () => {
  it('без входа → 401', async () => {
    const r = await onRequestGet({ request: new Request(URL0), env: { NICKMAP: memKV() }, data: { owner: false } });
    expect(r.status).toBe(401);
  });

  it('владельцу — последние записи, новые первыми; ov и служебные ключи не попадают', async () => {
    const kv = memKV();
    kv.m.set('ov', { value: '{"a":1}' });
    kv.m.set('errd:abc', { value: '1' });
    for (const i of [1, 2, 3, 4, 5]) kv.m.set(`err:2026-12-0${i}T00:00:00.000Z:h${i}`, { value: JSON.stringify({ message: 'm' + i }) });
    const r = await onRequestGet({ request: new Request(URL0 + '?n=3'), env: { NICKMAP: kv }, data: { owner: true } });
    const body = await r.json();
    expect(body.total).toBe(5);
    expect(body.errors.map((e) => e.message)).toEqual(['m5', 'm4', 'm3']);
    expect(body.errors[0].key).toBe('err:2026-12-05T00:00:00.000Z:h5');
    const def = await (await onRequestGet({ request: new Request(URL0), env: { NICKMAP: kv }, data: { owner: true } })).json();
    expect(def.errors).toHaveLength(5);
  });

  it('без KV — пустой список', async () => {
    const r = await onRequestGet({ request: new Request(URL0), env: {}, data: { owner: true } });
    expect(await r.json()).toEqual({ errors: [], storage: 'none' });
  });
});

describe('Worker: маршрут /api/err', () => {
  it('POST и GET доходят до обработчика, PUT — 404', async () => {
    const env = { NICKMAP: memKV(), OWNER_PASSWORD: 'pw' };
    expect((await worker.default.fetch(post(report), env)).status).toBe(204);
    expect((await worker.default.fetch(new Request(URL0), env)).status).toBe(401);
    expect((await worker.default.fetch(new Request(URL0, { method: 'PUT' }), env)).status).toBe(404);
  });
});
