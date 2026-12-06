// Сборка интерфейса: корень app/, статика из site/static, результат в dist/ (dist чистит scripts/build-site.mjs).
// Всё, что собрано из app/src/private/** (JS и CSS), кладётся в dist/private/ — сервер отдаёт эту папку
// только владельцу, посетитель получает 404.
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, 'app');
const PRIVATE_DIR = resolve(APP, 'src/private') + sep;
// Модули чанков приходят абсолютными путями, исходники CSS-ассетов (originalFileNames) — относительно app/.
const isPrivate = (id: string | null | undefined) => !!id && resolve(APP, id.split('?')[0] ?? id).startsWith(PRIVATE_DIR);

/** Имена классов CSS Modules: в dev читаемые «папка_Файл__класс» (overview_Records__wrap), в сборке — короткий хэш
 *  от пути файла и имени класса (стабилен между сборками, пока файл и класс не переименованы). */
const scopedName = (dev: boolean) => (local: string, file: string) => {
  const rel = relative(resolve(APP, 'src'), file.split('?')[0] ?? file).split(sep).join('/');
  if (dev) {
    const parts = rel.split('/');
    const base = (parts.at(-1) ?? '').replace(/\.module\.css$/, '');
    return `${parts.at(-2) ?? 'src'}_${base}__${local}`;
  }
  return '_' + createHash('sha256').update(rel + ':' + local).digest('base64url').replace(/[-_]/g, '').slice(0, 6);
};

export default defineConfig(({ command }) => ({
  root: APP,
  publicDir: resolve(here, 'site/static'),
  plugins: [react()],
  css: {
    // Обработка CSS — postcss (по умолчанию в Vite 8); lightningcss только сжимает в сборке.
    modules: { generateScopedName: scopedName(command === 'serve') },
  },
  build: {
    outDir: resolve(here, 'dist'),
    emptyOutDir: false,
    rolldownOptions: {
      output: {
        chunkFileNames: (c) =>
          isPrivate(c.facadeModuleId) || (c.moduleIds.length > 0 && c.moduleIds.every(isPrivate))
            ? 'private/[name]-[hash].js'
            : 'assets/[name]-[hash].js',
        assetFileNames: (a) =>
          a.originalFileNames.length > 0 && a.originalFileNames.every(isPrivate)
            ? 'private/[name]-[hash][extname]'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8788', '/data.json': 'http://localhost:8788', '/videos.json': 'http://localhost:8788' },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // CSS в тестах не обрабатывается; модули отдают стабильные имена _класс_<хэш файла> (classNameStrategy 'stable'),
    // поэтому тесты ищут элементы по ролям, текстам, id и data-атрибутам, а не по классам разделов.
    css: { modules: { classNameStrategy: 'stable' } },
  },
}));
