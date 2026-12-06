import { checkPassword, sessionCookie, json } from '../_lib/auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.OWNER_PASSWORD) return json({ error: 'not_configured' }, 503);
  let password = '';
  try {
    ({ password } = await request.json());
  } catch {}
  if (!(await checkPassword(env, password))) {
    await new Promise((r) => setTimeout(r, 800)); // замедляем перебор
    return json({ error: 'wrong_password' }, 401);
  }
  return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(env) });
}
