// Сборка интерфейса: корень app/, статика из site/static, результат в dist/ (dist чистит scripts/build-site.mjs).
// Всё, что собрано из app/src/private/** (JS и CSS), кладётся в dist/private/ — сервер отдаёт эту папку
// только владельцу, посетитель получает 404.
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, 'app');
const PRIVATE_DIR = resolve(APP, 'src/private') + sep;
// Модули чанков приходят абсолютными путями, исходники CSS-ассетов (originalFileNames) — относительно app/.
const isPrivate = (id: string | null | undefined) => !!id && resolve(APP, id.split('?')[0] ?? id).startsWith(PRIVATE_DIR);

export default defineConfig({
  root: APP,
  publicDir: resolve(here, 'site/static'),
  plugins: [react()],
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
  },
});
