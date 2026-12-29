// Сборка интерфейса: корень app/, статика из site/static, результат в dist/ (dist чистит scripts/build-site.mjs).
// Всё, что собрано из app/src/private/** (JS и CSS), кладётся в dist/private/ — сервер отдаёт эту папку
// только владельцу, посетитель получает 404.
/// <reference types="vitest/config" />
import { defineConfig, type Plugin, type Rolldown } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Адрес локального Worker (npm run dev); другой порт — DEV_PORT.
const WORKER_URL = `http://localhost:${process.env.DEV_PORT || 8788}`;
const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, 'app');
const PRIVATE_DIR = resolve(APP, 'src/private') + sep;
// Модули чанков приходят абсолютными путями, исходники CSS-ассетов (originalFileNames) — относительно app/.
const isPrivate = (id: string | null | undefined) => !!id && resolve(APP, id.split('?')[0] ?? id).startsWith(PRIVATE_DIR);

/** Имена классов CSS Modules: в dev читаемые «папка_Файл__класс» (overview_Records__wrap), в сборке — короткий хэш
 *  от пути файла и имени класса (стабилен между сборками, пока файл и класс не переименованы). */
const scopedName = (dev: boolean) => (local: string, file: string) => {
  const rel = relative(resolve(APP, 'src'), file.split('?')[0] ?? file)
    .split(sep)
    .join('/');
  if (dev) {
    const parts = rel.split('/');
    const base = (parts.at(-1) ?? '').replace(/\.module\.css$/, '');
    return `${parts.at(-2) ?? 'src'}_${base}__${local}`;
  }
  return (
    '_' +
    createHash('sha256')
      .update(rel + ':' + local)
      .digest('base64url')
      .replace(/[-_]/g, '')
      .slice(0, 6)
  );
};

/** Предзагрузка чанка открытой вкладки. Без неё чанк раздела начинает качаться только после главного скрипта
 *  и первой отрисовки React (lazy). Плагин кладёт в index.html (сразу за флагом владельца, до стилей) инлайн-скрипт с картой
 *  «вкладка → её JS-чанки и CSS» (без того, что и так грузит главный скрипт) и при старте по location.hash
 *  добавляет <link rel="modulepreload"> / <link rel="preload" as="style"> — параллельно с главным чанком.
 *  Только публичные вкладки (app/src/views/<вкладка>/View.tsx и «Настройки»): приватные посетителю отдают 404.
 *  Разбор адреса — регулярка RX из lib/route.ts; ссылки с crossorigin, как у Vite (иначе кэш не совпадёт и файл скачается дважды).
 *  Выбор вкладки — как resolveTab (lib/route.ts): неизвестная или приватная → «Обзор» (владельцу на своей
 *  приватной вкладке — ничего), «Настройки» — только на мобильной ширине (stores/media.ts MOBILE_QUERY).
 *  Ключ $uk — украинский словарь (i18n/uk.ts): качается сразу, если сохранён mafLang=uk. */
function preloadTab(): Plugin {
  const VIEW = /[\\/]app[\\/]src[\\/]views[\\/](?:([\w-]+)[\\/]View|(Settings))\.tsx$/;
  const UK = /[\\/]app[\\/]src[\\/]i18n[\\/]uk\.ts$/;
  return {
    name: 'mafia:preload-tab',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const chunks = Object.values(bundle).filter((c): c is Rolldown.OutputChunk => c.type === 'chunk');
        const byName = new Map(chunks.map((c) => [c.fileName, c]));
        const closure = (start: Rolldown.OutputChunk[]) => {
          const seen = new Set<string>();
          const walk = (c: Rolldown.OutputChunk) => {
            if (seen.has(c.fileName)) return;
            seen.add(c.fileName);
            c.imports.forEach((f) => byName.get(f) && walk(byName.get(f)!));
          };
          start.forEach(walk);
          return seen;
        };
        const initial = closure(chunks.filter((c) => c.isEntry));
        const files = (c: Rolldown.OutputChunk) =>
          [...closure([c])]
            .filter((f) => !initial.has(f))
            .flatMap((f) => [f, ...(byName.get(f)!.viteMetadata?.importedCss ?? [])])
            .filter((f, i, a) => a.indexOf(f) === i && !f.startsWith('private/'))
            .map((f) => '/' + f);
        const map: Record<string, string[]> = {};
        for (const c of chunks) {
          const id = c.facadeModuleId ?? '';
          const m = VIEW.exec(id);
          if (m && !isPrivate(id)) map[m[1] ? m[1] : 'settings'] = files(c);
          else if (UK.test(id)) map.$uk = files(c);
        }
        if (!map.overview || !map.$uk) throw new Error('preload-tab: не нашёл чанк «Обзора» или украинского словаря');
        const js =
          `(function(){var m=${JSON.stringify(map)};try{` +
          `var t=(/^#?([a-z-]*?)(?:\\.[\\w.-]+?)?(?:-[pf]\\d+)?$/.exec(location.hash)||[])[1]||'overview',h={}.hasOwnProperty;` +
          `if(t==='settings'&&!matchMedia('(max-width:900px)').matches)t='overview';` +
          `var l=h.call(m,t)?m[t]:window.__OWNER__&&/^(forecast|ask|nicks)$/.test(t)?[]:m.overview;` +
          `if(localStorage.getItem('mafLang')==='uk')l=l.concat(m.$uk);` +
          `l.forEach(function(u){var e=document.createElement('link');` +
          `if(/\\.css$/.test(u)){e.rel='preload';e.as='style'}else e.rel='modulepreload';e.crossOrigin='';` +
          `e.href=u;document.head.appendChild(e)})}catch(e){}})()`;
        // Сразу за флагом владельца и до любых <link rel="stylesheet">: иначе скрипт ждал бы загрузки CSS.
        const OWNER = '<script>window.__OWNER__=/*@@OWNER@@*/false</script>';
        const at = html.indexOf(OWNER);
        if (at < 0 || /<link[^>]*rel="stylesheet"/.test(html.slice(0, at))) throw new Error('preload-tab: флаг владельца должен стоять в <head> до стилей');
        return html.replace(OWNER, `${OWNER}\n<script>${js}</script>`);
      },
    },
  };
}

/** Предзагрузка шрифта (app/src/styles/fonts.css). Без неё браузер узнаёт о woff2 только после загрузки CSS и первой
 *  отрисовки React (когда видит текст) — шрифт приходит после первого кадра и текст перерисовывается. Кириллица и латиница
 *  (цифры) есть на каждом экране, поэтому качаются сразу — тем же адресом с хэшем, что в CSS, и с crossorigin
 *  (шрифты всегда запрашиваются в режиме CORS, иначе предзагрузка не совпадёт и файл скачается дважды). */
function preloadFont(): Plugin {
  const FILES = ['manrope-cyrillic-wght-normal.woff2', 'manrope-latin-wght-normal.woff2'];
  return {
    name: 'mafia:preload-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const assets = Object.values(ctx.bundle ?? {}).filter((a): a is Rolldown.OutputAsset => a.type === 'asset');
        const links = FILES.map((f) => {
          const a = assets.find((x) => x.originalFileNames.some((o) => o.endsWith('/' + f)));
          if (!a) throw new Error(`preload-font: в сборке нет ${f} (styles/fonts.css)`);
          return `<link rel="preload" href="/${a.fileName}" as="font" type="font/woff2" crossorigin>`;
        });
        return html.replace('</head>', links.join('\n') + '\n</head>');
      },
    },
  };
}

/** JS-чанк: из app/src/private/** — в private/, остальное — в assets/. */
const jsName = (c: Rolldown.PreRenderedChunk) =>
  isPrivate(c.facadeModuleId) || (c.moduleIds.length > 0 && c.moduleIds.every(isPrivate)) ? 'private/[name]-[hash].js' : 'assets/[name]-[hash].js';

export default defineConfig(({ command }) => ({
  root: APP,
  publicDir: resolve(here, 'site/static'),
  plugins: [react(), preloadTab(), preloadFont()],
  css: {
    // Обработка CSS — postcss (по умолчанию в Vite 8); lightningcss только сжимает в сборке.
    modules: { generateScopedName: scopedName(command === 'serve') },
  },
  build: {
    outDir: resolve(here, 'dist'),
    // Шрифты — всегда отдельными файлами: маленький woff2 (cyrillic-ext 2.5 КБ) иначе встал бы в CSS base64 и качался
    // на старте у всех, хотя нужен только при редких символах (unicode-range).
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    emptyOutDir: false,
    rolldownOptions: {
      output: {
        // Библиотеки (react, react-dom, scheduler, i18next, react-i18next, zustand и их зависимости) — отдельный чанк
        // vendor-<хэш>.js: код приложения меняется чаще, а vendor между деплоями остаётся в кэше браузера.
        // Помощники rolldown для CommonJS (react — CJS) он сам кладёт в крошечный rolldown-runtime-<хэш>.js — тоже стабильный.
        // @tanstack/react-virtual нужен только «Играм» — остаётся в их ленивом чанке, старт посетителя не растёт.
        codeSplitting: { groups: [{ name: 'vendor', test: /[\\/]node_modules[\\/](?!@tanstack[\\/])/ }] },
        chunkFileNames: jsName,
        assetFileNames: (a) =>
          a.originalFileNames.length > 0 && a.originalFileNames.every(isPrivate) ? 'private/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
  // Web Worker'ы (new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' })) Vite собирает отдельной
  // сборкой — chunkFileNames выше на неё не действуют. Воркер из app/src/private/** (прогноз) — тоже в private/.
  // Формат es: module-воркер; где он не поддерживается, client.ts считает в основном потоке.
  worker: {
    format: 'es' as const,
    rolldownOptions: { output: { entryFileNames: jsName, chunkFileNames: jsName } },
  },
  server: {
    // Порт занят — ошибка, а не соседний порт: иначе по привычному адресу откроется интерфейс другой сессии.
    // Из другой папки (worktree): UI_PORT=5174 npm run dev:ui; в той же папке второй экземпляр не пускает сам Vite.
    port: Number(process.env.UI_PORT || 5173),
    strictPort: true,
    proxy: { '/api': WORKER_URL, '/data.json': WORKER_URL, '/videos.json': WORKER_URL },
  },
  test: {
    environment: 'jsdom',
    // + тесты сервера (worker/*.test.js: модули functions/ и маршруты Worker).
    include: ['src/**/*.test.{ts,tsx}', '../worker/**/*.test.js', '../scripts/*.test.mjs'],
    setupFiles: ['src/test/setup.ts'],
    // CI (GitHub, 2 ядра, с покрытием) в разы медленнее Mac: тяжёлые тесты разделов не укладывались в 5 с.
    testTimeout: 30_000,
    // CSS в тестах не обрабатывается; модули отдают стабильные имена _класс_<хэш файла> (classNameStrategy 'stable'),
    // поэтому тесты ищут элементы по ролям, текстам, id и data-атрибутам, а не по классам разделов.
    css: { modules: { classNameStrategy: 'stable' } },
    // Покрытие: npm run coverage (отчёт — в coverage/ в корне). Пути — от app/. Не считаются: тесты и их помощники
    // (src/test/**: фикстуры, эталоны, setup), точка входа main.tsx, *.d.ts и обвязки Web Worker'ов (*.worker.ts —
    // две строки вызова serve(), в jsdom не запускаются; сам расчёт покрыт через запасной путь в основном потоке).
    // Пороги — фактические значения минус 1–2 п.п.: падают, если покрытие заметно просело. Подняли тесты — поднимите и пороги.
    coverage: {
      provider: 'v8',
      reportsDirectory: resolve(here, 'coverage'),
      reporter: ['text-summary', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/**/*.d.ts', 'src/**/*.worker.ts'],
      // Факт на 06.12.2026: всё — 95.6 / 87.8 / 96.5 / 96.9 (statements / branches / functions / lines);
      // lib/** — 98.5 / 95.4 / 99.1 / 98.9; private/lib/** — 98.7 / 93.5 / 100 / 99.0.
      thresholds: {
        statements: 94,
        branches: 86,
        functions: 95,
        lines: 95,
        // Расчёты — отдельно и выше: здесь пропущенная ветка — это неверная цифра на сайте.
        'src/lib/**': { statements: 97, branches: 94, functions: 98, lines: 97 },
        'src/private/lib/**': { statements: 97, branches: 92, functions: 98, lines: 97 },
      },
    },
  },
}));
