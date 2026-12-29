// Речи игроков по играм с видео → data/speeches.json: { gameId: {v: videoId, a: начало игры, s: [[slot, start, end, kind, summary], …]} }.
// Запуск: node scripts/videos/speeches.mjs [--video ID] [--game ID[,ID…]] [--limit N] [--jobs 3] [--force] [--api]
// Модель: по умолчанию локальный `claude -p` — лимиты подписки, API-ключ не используется никогда.
// Claude API (ANTHROPIC_API_KEY) — только с явным флагом --api (для GitHub Actions).
// Упёрлись в лимит (или 3 ошибки модели подряд) — останавливаемся с кодом 3, готовое уже сохранено.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, readJSON, writeJSON, validateSpeeches, bestSegments, speechesFor } from './lib.mjs';
import { dropAudio } from './whisper.mjs';
import { gameTranscript, gameWindow } from './transcript.mjs';
import { queueGame } from './queue.mjs';
import { loadGames } from './map.mjs';

const OUT = join(ROOT, 'data', 'speeches.json');
const VIDEOS = join(ROOT, 'data', 'videos.json');
const PROMPT = readFileSync(join(ROOT, 'scripts/videos/prompt.md'), 'utf8');
const API_MODEL = process.env.SPEECH_MODEL || 'claude-sonnet-5-5';
const USE_API = process.argv.includes('--api');
if (USE_API && !process.env.ANTHROPIC_API_KEY) throw new Error('--api требует ANTHROPIC_API_KEY');

export function buildPrompt(nicks, transcript, fk = []) {
  const seats = nicks.map((n, i) => `${i + 1} — ${n || '?'}${fk[i] ? ' (убит в первую ночь)' : ''}`).join('\n');
  return PROMPT.replace('{{SEATS}}', seats).replace('{{TRANSCRIPT}}', transcript);
}

// Без API-ключей в окружении: claude -p работает только по подписке.
function noKeyEnv() {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return env;
}

const SYSTEM = 'Ты аккуратный аналитик расшифровок. Отвечаешь только JSON.';

export function askCli(prompt, model = process.env.SPEECH_CLI_MODEL || 'opus') {
  return new Promise((resolve, reject) => {
    const p = spawn('claude', ['-p', '--model', model, '--tools', '', '--safe-mode', '--no-session-persistence', '--system-prompt', SYSTEM], {
      cwd: tmpdir(),
      stdio: ['pipe', 'pipe', 'pipe'],
      env: noKeyEnv(),
    });
    let out = '',
      err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`claude exit ${code}: ${err.slice(0, 300)}`))));
    p.stdin.end(prompt);
  });
}

/** Запрос к Claude API. maxTokens — предел на весь ответ вместе с размышлениями модели (Sonnet 5.5 размышляет по
 *  умолчанию): мал — на текст может ничего не остаться. Платим за написанное, а не за предел. Ответ — потоком: без него
 *  fetch обрывает запрос, который молчит дольше 5 минут. */
export async function askApi(prompt, model = API_MODEL, maxTokens = 64000) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: maxTokens, stream: true, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 300)}`);
  let text = '',
    stop = null,
    used = 0,
    buf = '';
  const line = (l) => {
    if (!l.startsWith('data:')) return;
    const e = JSON.parse(l.slice(5));
    if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') text += e.delta.text;
    else if (e.type === 'message_delta') {
      stop = e.delta.stop_reason ?? stop;
      used = e.usage?.output_tokens ?? used;
    } else if (e.type === 'error') throw new Error(`API ${e.error?.type}: ${e.error?.message}`);
  };
  const dec = new TextDecoder();
  for await (const chunk of r.body) {
    const lines = (buf + dec.decode(chunk, { stream: true })).split('\n');
    buf = lines.pop();
    lines.forEach(line);
  }
  line(buf);
  // Повторять такой запрос бессмысленно: упрётся в тот же предел и будет оплачен ещё раз.
  if (stop === 'max_tokens') throw Object.assign(new Error(`ответ не поместился в ${maxTokens} токенов (текста ${text.length} знаков)`), { final: true });
  if (stop !== 'end_turn') throw new Error(`ответ оборван: ${stop ?? 'соединение закрылось'} (токенов ${used}, текста ${text.length} знаков)`);
  return text;
}

export function parseAnswer(text) {
  const a = text.indexOf('['),
    b = text.lastIndexOf(']');
  if (a < 0 || b < a) throw new Error('в ответе нет JSON-массива');
  return JSON.parse(text.slice(a, b + 1));
}

export const LIMIT_RE = /usage limit|limit reached|rate.?limit|429|quota|credit balance|out of (?:extra )?usage/i;

// Версия разметки: 2 — Whisper в дырах субтитров; 3 — у речи есть этап (сколько игроков за столом, попил,
// почему последнее слово) и как кончилась игра (end). Игры с версией ниже переразмечаются.
const VER = 3;
// Как кончилась игра: город вывел всю мафию; мафия сравнялась с городом 3 в 3 / 2 в 2 / 1 в 1; угадайка.
const FINISH = new Set(['city', '3x3', '2x2', '1x1', 'guess', 'other']);

/** prev — сколько речей было в прошлой разметке: если стало заметно меньше — вторая попытка, сохраняем лучшую. */
export async function gameSpeeches(seg, game, prev = 0) {
  const transcript = await gameTranscript(seg, console.log);
  const [from, to] = gameWindow(seg);
  if (transcript.length < 500) throw new Error('пустая расшифровка');
  const prompt = buildPrompt(game.nicks, transcript, game.fk);
  const ask = USE_API ? askApi : askCli;
  let lastErr,
    best = null;
  for (let k = 0; k < 2; k++) {
    try {
      const raw = parseAnswer(await ask(prompt));
      const fin = raw.find((x) => x && typeof x === 'object' && 'finish' in x)?.finish;
      const got = { sp: validateSpeeches(raw, from, to), end: FINISH.has(fin) ? fin : '' };
      if (!best || got.sp.length > best.sp.length) best = got;
      if (got.sp.length >= prev * 0.8) return got;
      console.log(`  ${seg.v}: речей ${got.sp.length}, а было ${prev} — размечаю ещё раз`);
      if (k === 1) break;
    } catch (e) {
      lastErr = e;
      if (LIMIT_RE.test(e.message)) throw Object.assign(e, { limit: true });
      if (e.final) throw e;
      await new Promise((r) => setTimeout(r, 30000));
    }
  }
  if (best && best.sp.length >= prev * 0.8) return best;
  if (best) throw new Error(`речей ${best.sp.length}, а было ${prev} — оставляю прошлую разметку`);
  throw lastErr;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : null;
  };
  const force = args.includes('--force');
  const limit = Number(opt('--limit')) || Infinity;
  const videos = readJSON(VIDEOS, { videos: {} }).videos;
  const db = readJSON(OUT, {});
  const games = new Map(loadGames({ all: args.includes('--all') }).map((g) => [g.id, g]));
  const todo = [];
  for (const [gid, seg] of bestSegments(videos)) {
    if (opt('--video') && seg.v !== opt('--video')) continue;
    if (opt('--game') && !opt('--game').split(',').includes(gid)) continue;
    if (!games.has(gid)) continue; // игра fiim без --all
    if (speechesFor(db[gid], seg) && !force && db[gid].w >= VER) continue;
    if (db[gid]?.nosound && db[gid].v === seg.v && db[gid].a === seg.a && !force) continue; // в этом отрезке видео нет звука
    if (todo.length < limit) todo.push([gid, seg]);
  }
  console.log(`К разметке: ${todo.length} игр`);
  let k = 0,
    fails = 0,
    row = 0,
    stop = '';
  const worker = async () => {
    for (let job; !stop && (job = todo.shift()); ) {
      const [gid, seg] = job;
      const t0 = Date.now();
      try {
        const old = speechesFor(db[gid], seg);
        const { sp, end } = await gameSpeeches(seg, games.get(gid), old ? old.length : 0);
        // Перечитываем файл перед записью: другой запуск мог дописать свои игры.
        const cur = readJSON(OUT, {});
        cur[gid] = db[gid] = { v: seg.v, a: seg.a, w: VER, s: sp, ...(end && { end }) };
        writeJSON(OUT, cur);
        await queueGame(gid, seg).catch((e) => console.log(`  ${gid}: не положил в очередь разбора: ${e.message}`)); // разбор сделает GitHub
        row = 0;
        console.log(`[${++k}] ${gid} (${seg.v}) → ${sp.length} речей [${Math.round((Date.now() - t0) / 1000)} с]`);
      } catch (e) {
        if (/оставляю прошлую/.test(e.message)) {
          // Новая разметка дважды хуже старой: оставляем старую и больше её не трогаем (пометка keep).
          const cur = readJSON(OUT, {});
          cur[gid] = db[gid] = { ...db[gid], w: VER, keep: 1 };
          writeJSON(OUT, cur);
          console.log(`  ${gid} (${seg.v}): ${e.message}`);
          continue;
        }
        if (/пустая расшифровка/.test(e.message)) {
          // Даже Whisper ничего не услышал — в записи нет звука; больше не пробуем (повторить — --force).
          const cur = readJSON(OUT, {});
          cur[gid] = db[gid] = { v: seg.v, a: seg.a, nosound: 1 };
          writeJSON(OUT, cur);
          console.log(`  ${gid} (${seg.v}): нет звука — больше не размечаю`);
          continue;
        }
        fails++;
        const model = !/субтитр|расшифровк|звук|whisper|ffmpeg|речей/i.test(e.message);
        if (e.limit) stop = 'лимит подписки: ' + e.message.split('\n')[0].slice(0, 200);
        else if (model && ++row >= 3) stop = 'три ошибки модели подряд';
        console.log(`  ${gid} (${seg.v}) ошибка: ${e.message.split('\n')[0]}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Number(opt('--jobs')) || 3 }, worker));
  console.log(`Готово: ${k}, ошибок: ${fails}, всего игр с речами: ${Object.values(db).filter((e) => !e.nosound).length}`);
  // Звук (~200 МБ на видео) больше не нужен, когда все игры видео размечены по новой расшифровке.
  const left = new Set();
  for (const [gid, seg] of bestSegments(videos)) if (games.has(gid) && !(db[gid] && db[gid].w >= VER)) left.add(seg.v);
  for (const v of Object.keys(videos)) if (!left.has(v)) dropAudio(v);
  if (stop) {
    console.log(`ПАУЗА: ${stop}`);
    process.exit(3);
  }
}
