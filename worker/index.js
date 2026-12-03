// Точка входа Cloudflare Worker (основной способ деплоя).
// Использует те же модули, что и Pages Functions в functions/, поэтому логика одна:
//  • /private/* напрямую не отдаётся;
//  • в главную страницу владельцу вставляется приватный код;
//  • /api/* — вход, выход, сессия, правки ников, прокси к Claude, база речей по видео.
// Статика (data.json и т. п.) отдаётся напрямую, без запуска Worker (см. run_worker_first в wrangler.jsonc).
import { isOwner, json } from '../functions/_lib/auth.js';
import * as login from '../functions/api/login.js';
import * as logout from '../functions/api/logout.js';
import * as session from '../functions/api/session.js';
import * as nickmap from '../functions/api/nickmap.js';
import * as ask from '../functions/api/ask.js';
import * as videos from '../functions/api/videos.js';

const API = { '/api/login': login, '/api/logout': logout, '/api/session': session, '/api/nickmap': nickmap, '/api/ask': ask, '/api/videos': videos };
const METHOD = { GET: 'onRequestGet', POST: 'onRequestPost', PUT: 'onRequestPut' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const owner = await isOwner(request, env);
    const data = { owner };

    if (url.pathname.startsWith('/private/')) return new Response('Not found', { status: 404 });

    if (url.pathname.startsWith('/api/')) {
      const mod = API[url.pathname];
      const handler = mod && mod[METHOD[request.method]];
      if (!handler) return json({ error: 'not_found' }, 404);
      return handler({ request, env, data });
    }

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const res = await env.ASSETS.fetch(new URL('/index.html', url));
      if (!res.ok) return res;
      let html = await res.text();
      let priv = '';
      if (owner) {
        const p = await env.ASSETS.fetch(new URL('/private/app.js', url));
        if (p.ok) priv = await p.text();
      }
      html = html.replace('/*@@PRIVATE@@*/', () => priv).replace('/*@@OWNER@@*/false', owner ? 'true' : 'false');
      return new Response(html, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
