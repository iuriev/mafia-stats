// «Карточка вечера»: вертикальные картинки 1080×1920 (сторис Instagram, превью ссылки в Telegram) — по одной на стол вечера imafia
// и язык (dist/og/evening/<id>-ru.png, -uk.png) и подписи og (dist/og/evening/<id>.json: {ru:{title,desc}, uk:{…}});
// id — <дата> (один стол) или <дата>-<стол>. У вечера с двумя столами <дата>.* — копия первого стола (для старых ссылок).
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
const LAYOUT = 4;
const W = 1080;
const H = 1920;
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
/** «Вечер 28.10.2026» или «Вечер 28.10.2026, стол 2». */
const evTitle = (ev, t) => t('Вечер {{d}}', { d: fdate(ev.date) }) + (ev.table ? `, ${t('стол {{n}}', { n: ev.table })}` : '');

/** Подписи og: заголовок и описание (тройка мест). */
export function ogMeta(ev, t, nm) {
  const top = ev.rows
    .filter((r) => r.place <= 3)
    .slice(0, 3)
    .map((r) => `${r.place}. ${nm(r.k)} — ${r.pts}`)
    .join(' · ');
  return {
    title: `${evTitle(ev, t)} · Cappuccino Mafia Club`,
    desc: `${t('{{count}} игр', { count: ev.games.length })} · ${t('город')} ${ev.city} : ${ev.maf} ${t('мафия')}. ${top}`,
  };
}

/** Разметка карточки (satori), вертикальная 1080×1920 — под сторис Instagram. factText — из evcard.ts. */
export function cardTree(ev, t, nm, factText) {
  const best = ev.rows[0];
  const shown = ev.facts.slice(0, 3).map((f) => factText(f, t, nm));
  const rows = ev.rows.slice(0, TOP);
  const roles = ['Мирный', 'Шериф', 'Мафия', 'Дон'];
  const NUM = 112;
  const signed = (x) => (x > 0 ? '+' : '−') + Math.abs(x);

  const head = el(
    'div',
    { flexDirection: 'column', gap: 6 },
    txt({ fontSize: 34, fontWeight: 800, color: C.red }, 'Cappuccino Mafia Club'),
    txt({ fontSize: 84, fontWeight: 800, color: C.ink, lineHeight: 1.05 }, t('Вечер {{d}}', { d: fdate(ev.date) })),
    txt(
      { fontSize: 34, color: C.mut, paddingTop: 8 },
      `${ev.table ? `${t('Стол {{n}}', { n: ev.table })} · ` : ''}${t('{{count}} игр', { count: ev.games.length })} · ${t('{{count}} игроков', { count: ev.rows.length })}`,
    ),
    txt({ fontSize: 40, color: C.ink, fontWeight: 700 }, `${t('город')} ${ev.city} : ${ev.maf} ${t('мафия')}`),
  );

  const box = (color, ...ch) =>
    el('div', { flexDirection: 'column', background: C.pan, borderRadius: 24, padding: '24px 32px', borderLeft: `8px solid ${color}`, gap: 4 }, ...ch);

  const top = box(
    C.gold,
    txt({ fontSize: 30, fontWeight: 800, color: C.gold }, t('MVP вечера')),
    txt({ fontSize: 64, fontWeight: 800, color: C.ink, lineHeight: 1.1 }, cut(nm(best.k), 24)),
    txt(
      { fontSize: 32, color: C.mut },
      `${t('Баллы')} ${best.pts} · ${t('Побед {{w}} из {{n}}', { w: best.wins, n: best.games })}${best.ex ? ` · ${t('дополнительные баллы')} ${signed(best.ex)}` : ''}`,
    ),
  );

  const cell = (style, s) => txt({ width: NUM, justifyContent: 'center', ...style }, s);
  const table = el(
    'div',
    { flexDirection: 'column' },
    el(
      'div',
      { fontSize: 24, color: C.mut, fontWeight: 700, paddingBottom: 10, borderBottom: `2px solid ${C.line}` },
      txt({ width: 56 }, '#'),
      txt({ flexGrow: 1 }, t('Игрок')),
      cell({}, t('Баллы')),
      roles.map((r) => cell({}, t(r))),
    ),
    rows.map((r) =>
      el(
        'div',
        { height: 66, alignItems: 'center', fontSize: 32, color: C.ink, fontWeight: r.place === 1 ? 800 : 400, borderBottom: `1px solid ${C.line}` },
        txt({ width: 56, color: r.place <= 3 ? C.gold : C.mut, fontWeight: 800 }, r.place),
        txt({ flexGrow: 1, width: 0, overflow: 'hidden' }, cut(nm(r.k), 16)),
        cell({ fontWeight: 800 }, r.pts),
        r.roles.map(([w, n]) => cell({ color: n ? C.ink : C.line, fontSize: 30 }, n ? `${w}/${n}` : '—')),
      ),
    ),
    txt(
      { fontSize: 24, color: C.mut, paddingTop: 10 },
      `${t('Роли: побед из сыгранных')}${ev.rows.length > TOP ? ` · + ${t('{{count}} игроков', { count: ev.rows.length - TOP })}` : ''}`,
    ),
  );

  const factBoxes = shown.map((x) =>
    box(
      C.red,
      txt({ fontSize: 26, fontWeight: 700, color: C.mut }, x.label),
      txt({ fontSize: 40, fontWeight: 800, color: C.ink }, cut(x.who, 30)),
      txt({ fontSize: 30, color: C.mut }, x.value),
    ),
  );

  return el(
    'div',
    {
      width: W - 128,
      height: H - 300,
      flexDirection: 'column',
      background: C.bg,
      // сверху и снизу ~150 px закрывает интерфейс сторис Instagram
      padding: '150px 64px 150px',
      boxSizing: 'content-box',
      fontFamily: 'Manrope-latin, Manrope-cyrillic',
      gap: 32,
    },
    // без фактов картинка короче — содержимое по центру, а не пустота снизу
    el(
      'div',
      { flexDirection: 'column', gap: 32, flexGrow: 1, justifyContent: 'center' },
      head,
      top,
      table,
      factBoxes.length ? el('div', { flexDirection: 'column', gap: 20 }, factBoxes) : null,
    ),
    txt({ fontSize: 26, color: C.mut, justifyContent: 'center' }, SITE),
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
    const ids = ev.eveningIds(A).filter((d) => !only || only.includes(d.slice(0, 10)));
    for (const id of ids) {
      const e = ev.evening(A, id);
      const meta = {};
      for (const lang of ['ru', 'uk']) {
        const t = tFor(lang);
        meta[lang] = ogMeta(e, t, nm);
        const tree = cardTree(e, t, nm, ev.factText);
        const key = createHash('sha1')
          .update(JSON.stringify([LAYOUT, tree]))
          .digest('hex')
          .slice(0, 16);
        const cached = join(CACHE, `${id}-${lang}-${key}.png`);
        if (!existsSync(cached)) {
          writeFileSync(cached, await renderPng(tree));
          made++;
        }
        copyFileSync(cached, join(out, `${id}-${lang}.png`));
        if (e.table === 1) copyFileSync(cached, join(out, `${e.date}-${lang}.png`));
      }
      writeFileSync(join(out, `${id}.json`), JSON.stringify(meta));
      if (e.table === 1) writeFileSync(join(out, `${e.date}.json`), JSON.stringify(meta));
    }
    return { n: ids.length, made, ms: Date.now() - t0 };
  } finally {
    await vite.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await buildEveningCards({ dist: resolve(process.argv[2] || join(ROOT, 'dist')) });
  console.log(`карточки вечеров: ${r.n} карточек (столов), нарисовано ${r.made} картинок, ${r.ms} мс`);
}
