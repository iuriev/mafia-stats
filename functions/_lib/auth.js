// Сессия владельца: подписанная cookie «ms_owner=<срок>.<подпись>».
// Подпись — HMAC-SHA256 ключом, выведенным из пароля OWNER_PASSWORD:
// если сменить пароль, все старые сессии сразу перестают работать.
const COOKIE = 'ms_owner';
const DAYS = 90;
const enc = new TextEncoder();

const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function key(env) {
  if (!env.OWNER_PASSWORD) throw new Error('OWNER_PASSWORD is not set');
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('mafia-stats/session/' + env.OWNER_PASSWORD));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function sign(env, payload) {
  return b64url(await crypto.subtle.sign('HMAC', await key(env), enc.encode(payload)));
}

export async function isOwner(request, env) {
  if (!env.OWNER_PASSWORD) return false;
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return timingSafeEqual(sig, await sign(env, 'owner.' + exp));
}

export async function sessionCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
  const sig = await sign(env, 'owner.' + exp);
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}

export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function checkPassword(env, password) {
  if (!env.OWNER_PASSWORD || typeof password !== 'string') return false;
  const a = await crypto.subtle.digest('SHA-256', enc.encode(password));
  const b = await crypto.subtle.digest('SHA-256', enc.encode(env.OWNER_PASSWORD));
  return timingSafeEqual(b64url(a), b64url(b));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
