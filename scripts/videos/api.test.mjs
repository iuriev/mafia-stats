// askApi: ответ Claude API потоком — сборка текста и понятная ошибка, если модель остановилась раньше времени.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { askApi } from './speeches.mjs';

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
});

/** Подставной ответ: события SSE, нарезанные по size байт (кириллица и строки рвутся посередине, как в сети). */
function reply(events, size = 7) {
  const bytes = new TextEncoder().encode(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
  const calls = [];
  globalThis.fetch = async (_url, init) => {
    calls.push(JSON.parse(init.body));
    return new Response(
      new ReadableStream({
        start(c) {
          for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size));
          c.close();
        },
      }),
    );
  };
  return calls;
}
const delta = (type, key, v) => ({ type: 'content_block_delta', index: 0, delta: { type, [key]: v } });
const end = (stop_reason) => ({ type: 'message_delta', delta: { stop_reason }, usage: { output_tokens: 9 } });

test('текст собирается из кусков, размышления в него не попадают', async () => {
  const calls = reply([
    { type: 'ping' },
    delta('thinking_delta', 'thinking', '{не ответ}'),
    delta('text_delta', 'text', '{"summary":"Город '),
    delta('text_delta', 'text', 'победил"}'),
    end('end_turn'),
  ]);
  assert.equal(await askApi('вопрос', 'm'), '{"summary":"Город победил"}');
  assert.equal(calls[0].stream, true);
  assert.equal(calls[0].max_tokens, 64000);
});

test('всё ушло на размышления: ошибка называет предел и помечена как окончательная', async () => {
  reply([delta('thinking_delta', 'thinking', 'думаю'), end('max_tokens')]);
  await assert.rejects(askApi('вопрос', 'm', 100), (e) => e.final === true && /не поместился в 100 токенов/.test(e.message));
});

test('отказ, обрыв соединения и ошибка внутри потока — не «нет JSON», а причина', async () => {
  reply([end('refusal')]);
  await assert.rejects(askApi('в', 'm'), /оборван: refusal/);
  reply([delta('text_delta', 'text', '{')]);
  await assert.rejects(askApi('в', 'm'), /соединение закрылось/);
  reply([{ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]);
  await assert.rejects(askApi('в', 'm'), /overloaded_error/);
});
