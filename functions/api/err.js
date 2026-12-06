// Ошибки JS у посетителей (клиент — app/src/lib/errlog.ts).
//  • POST — принять отчёт: только с этого же сайта (Origin), тело ≤ 8 КБ, JSON с message. Ответ 204.
//    Хранится в KV NICKMAP под ключом «err:<ISO-время>:<хэш>» 30 дней. IP и cookie не сохраняются.
//    Одинаковая ошибка (message + stack) — не чаще раза в час (ключ «errd:<хэш>»), всего — не больше
//    DAY_CAP новых записей в сутки (счётчик «errc:<дата>»): чтобы мусор не съел лимит записей KV.
//  • GET — последние записи (только владельцу): /api/err?n=50 (до 200).
// Ключи nickmap.js («ov») с этими префиксами не пересекаются.
import { json } from '../_lib/auth.js';

export const MAX_BODY = 8192;
export const DAY_CAP = 50; // ×3 записи = до 150 из 1000 бесплатных в сутки, общих с правками ников
const TTL = 30 * 86400;
const enc = new TextEncoder();

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Проверенный и обрезанный отчёт или null, если это не он. owner — флаг владельца, проверенный сервером. */
export function clean(body, owner = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const message = str(body.message, 500).trim();
  if (!message) return null;
  return {
    message,
    stack: str(body.stack, 2048),
    url: str(body.url, 300).replace(/\?[^#]*/, ''),
    ver: str(body.ver, 80),
    ua: str(body.ua, 300),
    t: str(body.t, 40),
    owner, // по cookie на сервере, а не со слов клиента
  };
}

async function shortHash(s) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  return [...d.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (origin) return origin === new URL(request.url).origin;
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}

export async function onRequestPost({ request, env, data }) {
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'too_large' }, 413);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY) return json({ error: 'too_large' }, 413);
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const rec = clean(body, !!data?.owner);
  if (!rec) return json({ error: 'bad_report' }, 400);
  if (!env.NICKMAP) return new Response(null, { status: 204 });

  const h = await shortHash(rec.message + '\n' + rec.stack);
  if (await env.NICKMAP.get('errd:' + h)) return new Response(null, { status: 204 });
  const now = new Date();
  const dayKey = 'errc:' + now.toISOString().slice(0, 10);
  const count = Number(await env.NICKMAP.get(dayKey)) || 0;
  if (count >= DAY_CAP) return new Response(null, { status: 204 });

  await Promise.all([
    env.NICKMAP.put('errd:' + h, '1', { expirationTtl: 3600 }),
    env.NICKMAP.put(dayKey, String(count + 1), { expirationTtl: 2 * 86400 }),
    env.NICKMAP.put(`err:${now.toISOString()}:${h}`, JSON.stringify(rec), { expirationTtl: TTL }),
  ]);
  return new Response(null, { status: 204 });
}

export async function onRequestGet({ request, env, data }) {
  if (!data.owner) return json({ error: 'unauthorized' }, 401);
  if (!env.NICKMAP) return json({ errors: [], storage: 'none' });
  const n = Math.min(200, Math.max(1, Number(new URL(request.url).searchParams.get('n')) || 50));
  // Ключи в списке KV — по возрастанию (ISO-время в ключе), берём хвост.
  const names = [];
  let cursor;
  do {
    const page = await env.NICKMAP.list({ prefix: 'err:', cursor });
    for (const k of page.keys) names.push(k.name);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  const last = names.slice(-n).reverse();
  const values = await Promise.all(last.map((k) => env.NICKMAP.get(k, 'json')));
  return json({ total: names.length, errors: last.map((key, i) => ({ key, ...(values[i] || {}) })) });
}
