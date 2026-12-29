// E2E-проверки сайта в браузере (@playwright/test, только chromium): посетитель и владелец, 1280 и 390 px, «Укр».
// Запуск: npm run e2e. Сервер: если :8788 уже отвечает — используется он, иначе поднимается `npm run dev`.
// Из другой папки (worktree) — DEV_PORT=8789 npm run e2e: иначе проверится сервер той папки, что заняла :8788.
// Другой адрес: E2E_URL=https://… npm run e2e (сервер тогда не запускается).
// Владелец: пароль из OWNER_PASSWORD или .dev.vars (как scripts/smoke.mjs); без пароля owner-тесты пропускаются.
import { defineConfig } from '@playwright/test';
import type { E2EOptions } from './e2e/fixtures';

const URL = (process.env.E2E_URL || `http://localhost:${process.env.DEV_PORT || 8788}`).replace(/\/$/, '');

export default defineConfig<E2EOptions>({
  testDir: 'e2e',
  outputDir: 'e2e/.results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Только список в консоль: HTML-отчёт и trace не пишутся (в шаге входа участвует пароль).
  reporter: 'list',
  use: {
    baseURL: URL,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    locale: 'ru-RU',
    timezoneId: 'Europe/Kyiv',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'desktop', dependencies: ['setup'], testMatch: /\.spec\.ts$/, use: { viewport: { width: 1280, height: 800 }, mobile: false } },
    { name: 'mobile', dependencies: ['setup'], testMatch: /\.spec\.ts$/, use: { viewport: { width: 390, height: 844 }, mobile: true } },
  ],
  webServer: process.env.E2E_URL
    ? undefined
    : { command: 'npm run dev', url: URL, reuseExistingServer: true, timeout: 180_000, stdout: 'ignore', stderr: 'pipe' },
});
