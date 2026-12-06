// Вход владельца через форму на сайте; состояние (cookie сессии) — в e2e/.auth/owner.json (в .gitignore).
// Пароль: OWNER_PASSWORD или .dev.vars (как scripts/smoke.mjs). Нет пароля — шаг пропускается, owner-тесты тоже.
import { rmSync } from 'node:fs';
import { test as setup, expect } from '@playwright/test';
import { AUTH_FILE, ownerPassword } from './fixtures';

setup('вход владельца', async ({ page }) => {
  rmSync(AUTH_FILE, { force: true });
  const pw = ownerPassword();
  setup.skip(!pw, 'нет OWNER_PASSWORD и .dev.vars — тесты владельца пропускаются');
  // правки ников не записывать (при пустом KV приложение само отправляет PUT /api/nickmap)
  await page.route('**/api/nickmap', (r) => (r.request().method() === 'GET' ? r.continue() : r.fulfill({ json: { ok: true } })));
  await page.goto('/');
  await page.getByRole('button', { name: 'Войти' }).click();
  const dlg = page.getByRole('dialog', { name: 'Вход' });
  await expect(dlg).toBeVisible();
  try {
    await dlg.getByLabel('Пароль').fill(pw!);
  } catch {
    throw new Error('не удалось ввести пароль в форму входа'); // без значения пароля в тексте ошибки
  }
  await dlg.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('button', { name: 'Выйти', includeHidden: true }), 'вход не удался (неверный пароль?)').toBeAttached();
  await page.context().storageState({ path: AUTH_FILE });
});
