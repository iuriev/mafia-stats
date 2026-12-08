// og-теги «Карточки вечера» для ссылки /e/<дата>[/uk] (Worker и Pages Functions).
/** Ссылка вечера: /e/<дата>[-<стол>][/uk|/ru]; у вечера с двумя столами — карточка каждого стола. */
export const EV = /^\/e\/(\d{4}-\d{2}-\d{2}(?:-\d)?)(?:\/(uk|ru))?\/?$/;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** og-теги вечера в странице: подписи — из /og/evening/<дата>.json ({ru:{title,desc}, uk:{…}}), картинка — <дата>-<язык>.png.
 *  Нет такого вечера — страница как есть (общая картинка сайта). */
export async function withEveningOg(html, env, url, date, lang) {
  const res = await env.ASSETS.fetch(new URL(`/og/evening/${date}.json`, url));
  if (!res.ok) return html;
  const m = (await res.json())[lang];
  if (!m) return html;
  const set = (prop, v) => {
    html = html.replace(new RegExp(`(<meta property="${prop}" content=")[^"]*(")`), (_, a, b) => a + esc(v) + b);
  };
  set('og:title', m.title);
  set('og:description', m.desc);
  set('og:image', `${url.origin}/og/evening/${date}-${lang}.png`);
  // картинка вечера вертикальная — под сторис Instagram (scripts/og-evening.mjs)
  set('og:image:width', '1080');
  set('og:image:height', '1920');
  set('og:url', url.origin + url.pathname);
  return html.replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`).replace('<html lang="ru">', `<html lang="${lang}">`);
}
