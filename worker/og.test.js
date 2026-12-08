// Ссылка вечера /e/<дата>[/uk]: Worker отдаёт главную страницу с og-тегами вечера (functions/_lib/og.js).
import { describe, expect, it } from 'vitest';
import { EV, withEveningOg } from '../functions/_lib/og.js';
import worker from './index.js';

const HTML = `<html lang="ru"><head><title>Мафия</title>
<meta property="og:title" content="T">
<meta property="og:description" content="D">
<meta property="og:image" content="https://x/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="https://x/">
<script>window.__OWNER__=/*@@OWNER@@*/false</script></head></html>`;
const META = { ru: { title: 'Вечер 04.12.2026 · Club', desc: '4 игры · "1." <b>' }, uk: { title: 'Вечір 04.12.2026 · Club', desc: '4 гри' } };

function env(files) {
  return {
    ASSETS: {
      fetch: async (u) => {
        const p = new URL(u).pathname;
        return p in files ? new Response(files[p]) : new Response('nf', { status: 404 });
      },
    },
  };
}
const E = env({ '/index.html': HTML, '/og/evening/2026-12-04.json': JSON.stringify(META) });

describe('og вечера', () => {
  it('EV: дата и язык', () => {
    expect('/e/2026-12-04'.match(EV)?.slice(1)).toEqual(['2026-12-04', undefined]);
    expect('/e/2026-12-04/uk/'.match(EV)?.slice(1)).toEqual(['2026-12-04', 'uk']);
    expect('/e/2026-12-02-2/uk'.match(EV)?.slice(1)).toEqual(['2026-12-02-2', 'uk']);
    expect('/e/2026-12'.match(EV)).toBeNull();
  });

  it('/e/<дата>/uk: украинские подписи, картинка, адрес, язык страницы; флаг владельца подменён', async () => {
    const res = await worker.fetch(new Request('https://site.dev/e/2026-12-04/uk'), E);
    const html = await res.text();
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(html).toContain('<html lang="uk">');
    expect(html).toContain('<title>Вечір 04.12.2026 · Club</title>');
    expect(html).toContain('<meta property="og:image" content="https://site.dev/og/evening/2026-12-04-uk.png">');
    expect(html).toContain('<meta property="og:image:width" content="1080">');
    expect(html).toContain('<meta property="og:image:height" content="1920">');
    expect(html).toContain('<meta property="og:url" content="https://site.dev/e/2026-12-04/uk">');
    expect(html).toContain('<meta property="og:description" content="4 гри">');
    expect(html).toContain('window.__OWNER__=false');
  });

  it('кавычки и теги в подписи экранируются', async () => {
    const html = await withEveningOg(HTML, E, new URL('https://site.dev/e/2026-12-04'), '2026-12-04', 'ru');
    expect(html).toContain('content="4 игры · &quot;1.&quot; &lt;b&gt;"');
  });

  it('нет такого вечера — общая страница без замен', async () => {
    const res = await worker.fetch(new Request('https://site.dev/e/2020-01-01'), E);
    const html = await res.text();
    expect(html).toContain('content="https://x/og.png"');
    expect(html).toContain('<html lang="ru">');
    const noLang = await withEveningOg(
      HTML,
      env({ '/og/evening/2026-12-04.json': JSON.stringify({ ru: META.ru }) }),
      new URL('https://s/e/x'),
      '2026-12-04',
      'uk',
    );
    expect(noLang).toBe(HTML);
  });
});
