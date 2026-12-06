// Прокси к Anthropic Messages API для вкладки «Спросить». Только для владельца:
// ключ ANTHROPIC_API_KEY хранится в секретах Cloudflare и в браузер не попадает.
import { json } from '../_lib/auth.js';

const MAX_TOKENS = 4096;

export async function onRequestPost({ request, env, data }) {
  if (!data.owner) return json({ error: 'unauthorized' }, 401);
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'no_key' }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  if (!Array.isArray(body.messages) || !body.messages.length) return json({ error: 'no_messages' }, 400);

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS),
      ...(typeof body.system === 'string' ? { system: body.system } : {}),
      messages: body.messages,
      ...(Array.isArray(body.tools) ? { tools: body.tools } : {}),
    }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) return json({ error: out?.error?.message || `anthropic ${res.status}` }, res.status === 429 ? 429 : 502);
  return json(out);
}
