// Работает перед каждым запросом к страницам и /api (см. dist/_routes.json).
//  • /private/* (приватные чанки интерфейса) — только владельцу, остальным 404.
//  • В главной странице подменяется флаг владельца window.__OWNER__; приватные чанки
//    интерфейс грузит сам через import(), если флаг true.
import { isOwner } from './_lib/auth.js';

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  const owner = await isOwner(request, env);
  ctx.data.owner = owner;

  if (url.pathname.startsWith('/private/')) {
    if (!owner) return new Response('Not found', { status: 404 });
    // Приватный ответ владельцу: не кэшировать в общих кэшах (статика по умолчанию публичная).
    const res = await next();
    const r = new Response(res.body, res);
    r.headers.set('cache-control', 'private, no-store');
    return r;
  }

  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    const res = await next();
    if (!res.ok) return res;
    const html = (await res.text()).replace('/*@@OWNER@@*/false', owner ? 'true' : 'false');
    return new Response(html, {
      status: res.status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' },
    });
  }
  return next();
}
