// Работает перед каждым запросом к страницам и /api (см. dist/_routes.json).
//  • /private/* (приватные чанки интерфейса) — только владельцу, остальным 404.
//  • /e/<дата>[/uk] — главная страница с og-тегами вечера (functions/_lib/og.js).
//  • В главной странице подменяется флаг владельца window.__OWNER__; приватные чанки
//    интерфейс грузит сам через import(), если флаг true.
import { isOwner } from './_lib/auth.js';
import { EV, withEveningOg } from './_lib/og.js';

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

  const ev = url.pathname.match(EV);
  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html' || ev)) {
    const res = ev ? await env.ASSETS.fetch(new URL('/index.html', url)) : await next();
    if (!res.ok) return res;
    let html = (await res.text()).replace('/*@@OWNER@@*/false', owner ? 'true' : 'false');
    if (ev) html = await withEveningOg(html, env, url, ev[1], ev[2] === 'uk' ? 'uk' : 'ru');
    return new Response(html, {
      status: res.status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' },
    });
  }
  return next();
}
