// Работает перед каждым запросом к страницам и /api (см. dist/_routes.json).
//  • /private/* напрямую не отдаётся никому.
//  • В главную страницу для владельца вставляется приватный код (private/app.js)
//    и флаг владельца; остальные получают страницу без приватных разделов.
import { isOwner } from './_lib/auth.js';

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  const owner = await isOwner(request, env);
  ctx.data.owner = owner;

  if (url.pathname.startsWith('/private/')) return new Response('Not found', { status: 404 });

  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    const res = await next();
    if (!res.ok) return res;
    let html = await res.text();
    let priv = '';
    if (owner) {
      const p = await env.ASSETS.fetch(new URL('/private/app.js', url));
      if (p.ok) priv = await p.text();
    }
    html = html.replace('/*@@PRIVATE@@*/', () => priv).replace('/*@@OWNER@@*/false', owner ? 'true' : 'false');
    return new Response(html, {
      status: res.status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' },
    });
  }
  return next();
}
