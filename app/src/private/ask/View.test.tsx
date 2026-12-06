// «Спросить» у владельца: пустое состояние, готовые вопросы, цикл с run_analysis, no_key, «Новый разговор»,
// сброс при смене игрока, «Укр» (ответ Claude не переводится).
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { uk as ukBase } from '../../i18n/uk';
import { resetApp } from '../../test/app';
import { fixture, FIXTURE, hasGolden } from '../../test/golden';
import { videoDb } from '../../test/videos';
import { resetVideos } from '../../stores/videos';
import { setS } from '../../stores/settings';
import uk from './uk.json';
import { SUG } from './lib';
import { resetAsk, useAsk } from './store';

const runCode = vi.hoisted(() => vi.fn(async () => '42'));
vi.mock('./runCode', () => ({ runCode }));

type AskReply = { status?: number; body: unknown } | (() => Promise<never>);
let replies: AskReply[] = [];
const asks: { messages: { role: string; content: unknown }[]; tools: { name: string }[] }[] = [];

function stub() {
  const body = readFileSync(FIXTURE);
  const D = fixture();
  const f = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('data.json')) return new Response(new Uint8Array(body), { headers: { 'content-length': String(body.length) } });
    if (u.endsWith('videos.json')) return Response.json(videoDb(D));
    if (u === '/api/ask') {
      asks.push(JSON.parse(String(init!.body)));
      const r = replies.shift();
      if (typeof r === 'function') return r();
      return Response.json(r?.body ?? {}, { status: r?.status ?? 200 });
    }
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', f);
  return f;
}

const TOOL_USE = {
  content: [
    { type: 'text', text: 'Считаю.' },
    { type: 'tool_use', id: 'tu1', name: 'run_analysis', input: { code: 'return 42;' } },
  ],
  stop_reason: 'tool_use',
};
const DONE = { content: [{ type: 'text', text: 'Ответ: <b>42</b> игры.' }], stop_reason: 'end_turn' };

async function open(hash = 'ask-p5686') {
  history.replaceState(null, '', '/#' + hash);
  render(<App />);
  return screen.findByText('Спроси что угодно про игры');
}

describe.skipIf(!hasGolden('videos'))('Спросить', () => {
  beforeEach(async () => {
    await resetApp({ owner: true, hash: 'ask-p5686' });
    resetVideos();
    resetAsk();
    useAsk.setState({ off: false });
    replies = [];
    asks.length = 0;
    runCode.mockClear();
    stub();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('пустое состояние: число игр, ник, готовые вопросы', async () => {
    const h = await open();
    const p = h.nextElementSibling!;
    expect(p.textContent).toMatch(/^Claude посчитает ответ кодом по \d+ играм текущего фильтра; «я» — это KHARKIV \(\d+ игр\)\. Например/);
    const [, a, m] = p.textContent!.match(/по (\d+) играм.*\((\d+) игр/)!;
    expect(+a!).toBeGreaterThan(+m!);
    expect(document.querySelectorAll('button[data-s]')).toHaveLength(SUG.length);
    expect(screen.getByRole('button', { name: SUG[5] })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Вопрос' })).toHaveAttribute('placeholder', 'Например: кого я чаще всего убиваю первым, когда я дон?');
  });

  it('готовый вопрос → tool_use → runCode → tool_result → ответ текстом', async () => {
    replies = [{ body: TOOL_USE }, { body: DONE }];
    await open();
    await userEvent.click(screen.getByRole('button', { name: SUG[5] }));
    await screen.findByText('Ответ: <b>42</b> игры.');
    expect(document.querySelector('[data-msg="a"] b')).toBeNull(); // HTML не разбирается
    expect(document.querySelector('[data-msg="q"]')).toHaveTextContent(SUG[5]!);
    expect(asks).toHaveLength(2);
    const first = asks[0]!;
    expect(first.tools.map((t) => t.name)).toEqual(['run_analysis']);
    expect(first.messages).toHaveLength(1);
    const c0 = first.messages[0]!.content as string;
    expect(c0).toMatch(/^Ты — аналитик спортивной мафии/);
    expect(c0).toContain('от лица игрока KHARKIV (его id "5686")');
    expect(c0).toContain('период = За всё время.');
    expect(c0).toContain('Отвечай по-русски');
    expect(c0.endsWith('\n\nВопрос: ' + SUG[5])).toBe(true);
    expect(runCode).toHaveBeenCalledTimes(1);
    const [code, games, me] = runCode.mock.calls[0] as unknown as [string, { id: string }[], string];
    expect(code).toBe('return 42;');
    expect(me).toBe('5686');
    expect(games.length).toBeGreaterThan(100);
    const second = asks[1]!.messages;
    expect(second).toHaveLength(3);
    expect(second[1]).toEqual({ role: 'assistant', content: TOOL_USE.content });
    expect(second[2]).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: '42', is_error: false }] });
    expect(screen.getByRole('button', { name: 'Спросить' })).toBeEnabled();
    expect(document.getElementById('ast')).toHaveTextContent('');
  });

  it('свой вопрос: Enter отправляет, Shift+Enter — перенос строки; ошибка кода уходит модели', async () => {
    runCode.mockRejectedValueOnce(new Error('boom'));
    replies = [{ body: TOOL_USE }, { body: DONE }];
    await open();
    const box = screen.getByRole('textbox', { name: 'Вопрос' });
    await userEvent.type(box, 'мой лучший{Shift>}{Enter}{/Shift}месяц');
    expect(asks).toHaveLength(0);
    await userEvent.type(box, '{Enter}');
    await screen.findByText('Ответ: <b>42</b> игры.');
    expect(box).toHaveValue('');
    expect(document.querySelector('[data-msg="q"]')!.textContent).toBe('мой лучший\nмесяц');
    expect(asks[1]!.messages[2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'tu1', content: 'Ошибка: boom', is_error: true }]);
  });

  it('no_key → сообщение о недоступности, разговор пуст', async () => {
    replies = [{ status: 503, body: { error: 'no_key' } }];
    await open();
    await userEvent.click(screen.getByRole('button', { name: SUG[0] }));
    expect(await screen.findByText(/Вопросы своими словами пока недоступны/)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-msg]')).toHaveLength(0);
    expect(screen.getByText('Спроси что угодно про игры')).toBeInTheDocument();
  });

  it('429 и 401 — понятные ошибки', async () => {
    replies = [
      { status: 429, body: { error: 'x' } },
      { status: 401, body: { error: 'unauthorized' } },
    ];
    await open();
    await userEvent.click(screen.getByRole('button', { name: SUG[0] }));
    expect(await screen.findByText('Слишком много запросов подряд, подожди минуту.')).toHaveAttribute('data-err');
    await userEvent.click(screen.getByRole('button', { name: SUG[1] }));
    expect(await screen.findByText('Сессия истекла — войди заново.')).toHaveAttribute('data-err');
    // ошибочный ответ не уходит в историю второго запроса
    expect(asks[1]!.messages.map((m) => m.role)).toEqual(['user', 'user']);
  });

  it('«Новый разговор» прерывает запрос и очищает; поздний ответ не появляется', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    replies = [async () => (await gate, Response.json(DONE)) as never];
    await open();
    await userEvent.click(screen.getByRole('button', { name: SUG[0] }));
    await waitFor(() => expect(asks).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Спросить' })).toBeDisabled();
    expect(document.getElementById('ast')).toHaveTextContent('Думаю…');
    await userEvent.click(screen.getByRole('button', { name: 'Новый разговор' }));
    expect(document.querySelectorAll('[data-msg]')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Спросить' })).toBeEnabled();
    await act(async () => {
      release();
      await gate;
    });
    expect(screen.queryByText('Ответ: <b>42</b> игры.')).toBeNull();
    expect(screen.getByText('Спроси что угодно про игры')).toBeInTheDocument();
  });

  it('смена игрока сбрасывает разговор', async () => {
    replies = [{ body: DONE }];
    await open();
    await userEvent.click(screen.getByRole('button', { name: SUG[0] }));
    await screen.findByText('Ответ: <b>42</b> игры.');
    act(() => setS({ me: 2554 }));
    expect(document.querySelectorAll('[data-msg]')).toHaveLength(0);
  });

  it('«Укр»: интерфейс по-украински, вопрос и системный текст с «Отвечай по-украински», ответ не переводится', async () => {
    replies = [{ body: { content: [{ type: 'text', text: 'Готовые вопросы' }], stop_reason: 'end_turn' } }];
    await open();
    await act(() => setLang('uk'));
    expect(await screen.findByText('Запитай що завгодно про ігри')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Готові питання' })).toBeInTheDocument();
    const q = (uk as Record<string, string>)[SUG[5]!]!;
    await userEvent.click(screen.getByRole('button', { name: q }));
    await waitFor(() => expect(document.querySelector('[data-msg="a"]')).toHaveTextContent('Готовые вопросы'));
    const c0 = asks[0]!.messages[0]!.content as string;
    expect(c0).toContain('Отвечай по-украински');
    expect(c0).toContain('период = За весь час.');
    expect(c0.endsWith('Вопрос: ' + q)).toBe(true);
  });

  it('все фразы раздела переведены', () => {
    const src = readFileSync(resolve(__dirname, 'View.tsx'), 'utf8') + readFileSync(resolve(__dirname, 'store.ts'), 'utf8');
    const used = new Set([...src.matchAll(/\bt\('([^']+)'\)/g)].map((m) => m[1]!));
    for (const m of src.matchAll(/(?:note = |\? |: |setStatus\()'([А-Я][^']*)'/g)) used.add(m[1]!);
    SUG.forEach((s) => used.add(s));
    const U = { ...(ukBase as Record<string, string>), ...(uk as Record<string, string>) };
    expect(used.size).toBeGreaterThan(20);
    expect([...used].filter((k) => !U[k])).toEqual([]);
    expect(Object.values(U).filter((v) => /[ыэёъ]/i.test(v))).toEqual([]);
  });
});
