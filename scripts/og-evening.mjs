// «Карточка вечера»: картинки 1200×630 для превью ссылки в Telegram — по одной на вечер imafia и язык
// (dist/og/evening/<дата>-ru.png, -uk.png) и подписи og (dist/og/evening/<дата>.json: {ru:{title,desc}, uk:{…}}).
// Расчёт и тексты — те же модули интерфейса (app/src/lib/stats/evcard.ts), загружаются через Vite (TypeScript).
// Рисует satori (разметка → SVG) + resvg (SVG → PNG), шрифт — Manrope (@fontsource/manrope, статичные начертания).
// Картинки кэшируются в node_modules/.cache/og-evening по хэшу содержимого: пересобираются только изменившиеся вечера.
// Запуск отдельно: node scripts/og-evening.mjs [dist] — нужен готовый dist/data.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { createInstance } from 'i18next';
import satori from 'satori';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'node_modules/.cache/og-evening');
const SITE = 'mafia-stats.ivan-iuriev.workers.dev';
/** Меняй при правке разметки картинки — иначе кэш отдаст старые. */
const LAYOUT = 1;
const W = 1200;
const H = 630;
const C = { bg: '#141416', pan: '#1d1d22', line: '#2c2c33', ink: '#f3f0e8', mut: '#9b9ba8', red: '#e03a45', gold: '#e8b53a' };
const TOP = 10;

/** Словари: общий + разделов (как app/src/i18n: ru — только плюралы, ключ — русская фраза). */
export function dictionaries(root = ROOT) {
  const load = (lang) => {
    const views = join(root, 'app/src/views');
    const parts = [JSON.parse(readFileSync(join(root, `app/src/i18n/${lang}.json`), 'utf8'))];
    for (const v of readdirSync(views)) {
      const f = join(views, v, `${lang}.json`);
      if (existsSync(f)) parts.push(JSON.parse(readFileSync(f, 'utf8')));
    }
    return Object.assign({}, ...parts);
  };
  return { ru: load('ru'), uk: load('uk') };
}

export function makeT(dict) {
  const i = createInstance();
  void i.init({
    resources: { ru: { translation: dict.ru }, uk: { translation: dict.uk } },
    lng: 'ru',
    fallbackLng: 'ru',
    keySeparator: false,
    nsSeparator: false,
    returnEmptyString: false,
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return (lang) => i.getFixedT(lang);
}

const font = (sub, w) => readFileSync(join(ROOT, `node_modules/@fontsource/manrope/files/manrope-${sub}-${w}-normal.woff2`));
let FONTS;
function fonts() {
  // подмножества — разными именами: satori ищет недостающий знак в следующем шрифте списка fontFamily
  FONTS ??= [400, 700, 800].flatMap((w) => ['latin', 'cyrillic'].map((sub) => ({ name: 'Manrope-' + sub, data: font(sub, w), weight: w, style: 'normal' })));
  return FONTS;
}

/** Элемент разметки satori. */
const el = (type, style, ...children) => ({
  type,
  props: { style: { display: 'flex', ...style }, children: children.flat().filter((c) => c !== null && c !== false) },
});
const txt = (style, s) => el('div', style, String(s));
const fdate = (d) => d.split('-').reverse().join('.');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Подписи og: заголовок и описание (тройка мест). */
export function ogMeta(ev, t, nm) {
  const top = ev.rows
    .filter((r) => r.place <= 3)
    .slice(0, 3)
    .map((r) => `${r.place}. ${nm(r.k)} — ${r.pts}`)
    .join(' · ');
  return {
    title: `${t('Вечер {{d}}', { d: fdate(ev.date) })} · Cappuccino Mafia Club`,
    desc: `${t('{{count}} игр', { count: ev.games.length })} · ${t('город')} ${ev.city} : ${ev.maf} ${t('мафия')}. ${top}`,
  };
}

/** Разметка карточки (satori). factText — из evcard.ts. */
export function cardTree(ev, t, nm, factText) {
  const mvp = ev.rows[0];
  const facts = ev.facts.filter((f) => f.t !== 'ex');
  const shown = (facts.length ? facts : ev.facts).slice(0, 2).map((f) => factText(f, t, nm));
  const rows = ev.rows.slice(0, TOP);
  const rowH = rows.length > 8 ? 34 : 40;

  const head = el(
    'div',
    { justifyContent: 'space-between', alignItems: 'flex-end' },
    el(
      'div',
      { flexDirection: 'column' },
      txt({ fontSize: 24, fontWeight: 800, color: C.red }, 'Cappuccino Mafia Club'),
      txt({ fontSize: 52, fontWeight: 800, color: C.ink, lineHeight: 1.1 }, t('Вечер {{d}}', { d: fdate(ev.date) })),
    ),
    el(
      'div',
      { flexDirection: 'column', alignItems: 'flex-end', fontSize: 24, color: C.mut },
      txt({}, `${t('{{count}} игр', { count: ev.games.length })} · ${t('{{count}} игроков', { count: ev.rows.length })}`),
      txt({ color: C.ink, fontWeight: 700 }, `${t('город')} ${ev.city} : ${ev.maf} ${t('мафия')}`),
    ),
  );

  const table = el(
    'div',
    { flexDirection: 'column', width: 600 },
    el(
      'div',
      { fontSize: 18, color: C.mut, fontWeight: 700, paddingBottom: 6, borderBottom: `1px solid ${C.line}` },
      txt({ width: 56 }, '#'),
      txt({ flexGrow: 1 }, t('Игрок')),
      txt({ width: 100, justifyContent: 'flex-end' }, t('Баллы')),
      txt({ width: 100, justifyContent: 'flex-end' }, t('Побед')),
    ),
    rows.map((r) =>
      el(
        'div',
        {
          height: rowH,
          alignItems: 'center',
          fontSize: 24,
          color: r.place === 1 ? C.ink : C.ink,
          fontWeight: r.place === 1 ? 800 : 400,
          borderBottom: `1px solid ${C.line}`,
        },
        txt({ width: 56, color: r.place <= 3 ? C.gold : C.mut, fontWeight: 800 }, r.place),
        txt({ flexGrow: 1, width: 0, overflow: 'hidden' }, cut(nm(r.k), 24)),
        txt({ width: 100, justifyContent: 'flex-end', fontWeight: 800 }, r.pts),
        txt({ width: 100, justifyContent: 'flex-end', color: C.mut }, `${r.wins}/${r.games}`),
      ),
    ),
    ev.rows.length > TOP ? txt({ fontSize: 18, color: C.mut, paddingTop: 6 }, `+ ${t('{{count}} игроков', { count: ev.rows.length - TOP })}`) : null,
  );

  const box = (style, ...ch) => el('div', { flexDirection: 'column', background: C.pan, borderRadius: 18, padding: '18px 22px', ...style }, ...ch);
  const side = el(
    'div',
    { flexDirection: 'column', width: 440, gap: 14 },
    box(
      { borderLeft: `6px solid ${C.gold}` },
      txt({ fontSize: 20, fontWeight: 800, color: C.gold, letterSpacing: 1 }, t('MVP вечера')),
      txt({ fontSize: 40, fontWeight: 800, color: C.ink, lineHeight: 1.15 }, cut(nm(mvp.k), 18)),
      txt(
        { fontSize: 22, color: C.mut },
        `${mvp.pts} · ${t('Побед')} ${mvp.wins}/${mvp.games}${mvp.ex ? ` · ${t('Доп')} ${mvp.ex > 0 ? '+' : '−'}${Math.abs(mvp.ex)}` : ''}`,
      ),
    ),
    shown.map((x) =>
      box(
        { borderLeft: `6px solid ${C.red}` },
        txt({ fontSize: 18, fontWeight: 700, color: C.mut }, x.label),
        txt({ fontSize: 26, fontWeight: 800, color: C.ink }, cut(x.who, 22)),
        txt({ fontSize: 20, color: C.mut }, x.value),
      ),
    ),
  );

  return el(
    'div',
    {
      width: W - 112,
      height: H - 68,
      flexDirection: 'column',
      background: C.bg,
      padding: '40px 56px 28px',
      boxSizing: 'content-box',
      fontFamily: 'Manrope-latin, Manrope-cyrillic',
      gap: 22,
    },
    head,
    el('div', { justifyContent: 'space-between', flexGrow: 1 }, table, side),
    txt({ fontSize: 18, color: C.mut, justifyContent: 'flex-end' }, SITE),
  );
}

export async function renderPng(tree) {
  const svg = await satori(tree, { width: W, height: H, fonts: fonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
}

/** Все карточки вечеров в <dist>/og/evening/. Возвращает {n, made, ms}. */
export async function buildEveningCards({ dist = join(ROOT, 'dist'), only } = {}) {
  const t0 = Date.now();
  const vite = await createServer({
    configFile: join(ROOT, 'vite.config.ts'),
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'warn',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const ev = await vite.ssrLoadModule('/src/lib/stats/evcard.ts');
    const sel = await vite.ssrLoadModule('/src/lib/select.ts');
    const pl = await vite.ssrLoadModule('/src/lib/players.ts');
    const D = JSON.parse(readFileSync(join(dist, 'data.json'), 'utf8'));
    const ctx = { D, OV: D.OV ?? {} };
    const { A } = sel.selectGames(D, pl.makeKey(ctx), { src: 'all', per: 'all' }, D.ME);
    const nm = (k) => pl.name(D, k);
    const tFor = makeT(dictionaries());
    const out = join(dist, 'og/evening');
    mkdirSync(out, { recursive: true });
    mkdirSync(CACHE, { recursive: true });
    let made = 0;
    const dates = ev.eveningDates(A).filter((d) => !only || only.includes(d));
    for (const date of dates) {
      const e = ev.evening(A, date);
      const meta = {};
      for (const lang of ['ru', 'uk']) {
        const t = tFor(lang);
        meta[lang] = ogMeta(e, t, nm);
        const tree = cardTree(e, t, nm, ev.factText);
        const key = createHash('sha1')
          .update(JSON.stringify([LAYOUT, tree]))
          .digest('hex')
          .slice(0, 16);
        const cached = join(CACHE, `${date}-${lang}-${key}.png`);
        if (!existsSync(cached)) {
          writeFileSync(cached, await renderPng(tree));
          made++;
        }
        copyFileSync(cached, join(out, `${date}-${lang}.png`));
      }
      writeFileSync(join(out, `${date}.json`), JSON.stringify(meta));
    }
    return { n: dates.length, made, ms: Date.now() - t0 };
  } finally {
    await vite.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await buildEveningCards({ dist: resolve(process.argv[2] || join(ROOT, 'dist')) });
  console.log(`карточки вечеров: ${r.n} вечеров, нарисовано ${r.made} картинок, ${r.ms} мс`);
}
