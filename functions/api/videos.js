// База речей по видео игр — только владельцу (файл лежит в /private/, напрямую не отдаётся).
import { json } from '../_lib/auth.js';
export async function onRequestGet({ request, env, data }) {
  if (!data.owner) return json({ error: 'not_found' }, 404);
  const r = await env.ASSETS.fetch(new URL('/private/videos.json', request.url));
  if (!r.ok) return json({ V: {}, G: {} });
  return new Response(r.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' } });
}
