// Ручные правки «ник fiim → игрок imafia».
// Читать может любой (от них зависит общая статистика), менять — только владелец.
// Хранятся в Cloudflare KV (привязка NICKMAP). Без неё — 501, и приложение хранит правки в браузере.
// Базовые правки лежат в репозитории: data/nick-overrides.json.
import { json } from '../_lib/auth.js';

export async function onRequestGet({ env }) {
  if (!env.NICKMAP) return json({ ov: null, storage: 'none' });
  const ov = await env.NICKMAP.get('ov', 'json');
  return json({ ov, storage: 'kv' });
}

export async function onRequestPut({ request, env, data }) {
  if (!data.owner) return json({ error: 'unauthorized' }, 401);
  if (!env.NICKMAP) return json({ error: 'no_storage' }, 501);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const ov = body && body.ov;
  if (!ov || typeof ov !== 'object' || Array.isArray(ov)) return json({ error: 'bad_ov' }, 400);
  const clean = {};
  for (const [k, v] of Object.entries(ov)) {
    if (typeof k === 'string' && k.length <= 80 && (v === null || (Number.isInteger(v) && v > 0))) clean[k] = v;
  }
  await env.NICKMAP.put('ov', JSON.stringify(clean));
  return json({ ok: true, count: Object.keys(clean).length });
}
