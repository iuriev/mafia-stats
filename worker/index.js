// Точка входа Cloudflare Worker (основной способ деплоя).
// Использует те же модули, что и Pages Functions в functions/, поэтому логика одна:
//  • /private/* (приватные чанки интерфейса) — только владельцу, остальным 404;
//  • в главной странице подменяется флаг владельца window.__OWNER__;
//  • /e/<дата>[/uk] — та же страница с og-тегами вечера (картинка и подпись из dist/og/evening/, их пишет сборка),
//    чтобы ссылка в Telegram раскрывалась карточкой вечера; интерфейс сам переходит на #evening.<дата>;
//  • /api/* — вход, выход, сессия, правки ников, прокси к Claude, ошибки JS посетителей.
// Статика (data.json, videos.json и т. п.) отдаётся напрямую, без запуска Worker (см. run_worker_first в wrangler.jsonc).
import { isOwner, json } from '../functions/_lib/auth.js';
import { EV, withEveningOg } from '../functions/_lib/og.js';
import * as login from '../functions/api/login.js';
import * as logout from '../functions/api/logout.js';
import * as session from '../functions/api/session.js';
import * as nickmap from '../functions/api/nickmap.js';
import * as ask from '../functions/api/ask.js';
import * as err from '../functions/api/err.js';

const API = { '/api/login': login, '/api/logout': logout, '/api/session': session, '/api/nickmap': nickmap, '/api/ask': ask, '/api/err': err };
const METHOD = { GET: 'onRequestGet', POST: 'onRequestPost', PUT: 'onRequestPut' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const owner = await isOwner(request, env);
    const data = { owner };

    if (url.pathname.startsWith('/private/')) return owner ? noStore(await env.ASSETS.fetch(request)) : new Response('Not found', { status: 404 });

    if (url.pathname.startsWith('/api/')) {
      const mod = API[url.pathname];
      const handler = mod && mod[METHOD[request.method]];
      if (!handler) return json({ error: 'not_found' }, 404);
      return handler({ request, env, data });
    }

    const ev = url.pathname.match(EV);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html' || ev)) {
      const res = await env.ASSETS.fetch(new URL('/index.html', url));
      if (!res.ok) return res;
      let html = (await res.text()).replace('/*@@OWNER@@*/false', owner ? 'true' : 'false');
      if (ev) html = await withEveningOg(html, env, url, ev[1], ev[2] === 'uk' ? 'uk' : 'ru');
      return new Response(html, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' },
      });
    }
    return env.ASSETS.fetch(request);
  },
};

/** Приватный ответ владельцу: не кэшировать в общих кэшах (ASSETS ставит публичный cache-control). */
function noStore(res) {
  const r = new Response(res.body, res);
  r.headers.set('cache-control', 'private, no-store');
  return r;
}
