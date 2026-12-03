// Речи игроков по играм с видео → data/speeches.json: { gameId: {v: videoId, a: начало игры, s: [[slot, start, end, kind, summary], …]} }.
// Запуск: node scripts/videos/speeches.mjs [--video ID] [--game ID] [--limit N] [--jobs 3] [--force] [--api]
// Модель: по умолчанию локальный `claude -p` — лимиты подписки, API-ключ не используется никогда.
// Claude API (ANTHROPIC_API_KEY) — только с явным флагом --api (для GitHub Actions).
// Упёрлись в лимит (или 3 ошибки модели подряд) — останавливаемся с кодом 3, готовое уже сохранено.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, readJSON, writeJSON, sliceSubs, validateSpeeches, bestSegments, speechesFor } from './lib.mjs';
import { coverage, dropAudio } from './whisper.mjs';
import { gameTranscript, gameWindow, holeSeconds, MIN_HOLES } from './transcript.mjs';
import { queueGame } from './queue.mjs';
import { loadGames } from './map.mjs';

const OUT = join(ROOT, 'data', 'speeches.json');
const VIDEOS = join(ROOT, 'data', 'videos.json');
const PROMPT = readFileSync(join(ROOT, 'scripts/videos/prompt.md'), 'utf8');
const API_MODEL = process.env.SPEECH_MODEL || 'claude-sonnet-5-5';
const USE_API = process.argv.includes('--api');
if (USE_API && !process.env.ANTHROPIC_API_KEY) throw new Error('--api требует ANTHROPIC_API_KEY');

export function buildPrompt(nicks, transcript) {
  const seats = nicks.map((n, i) => `${i + 1} — ${n || '?'}`).join('\n');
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

export function askCli(prompt, model = 'sonnet') {
  return new Promise((resolve, reject) => {
    const p = spawn('claude', ['-p', '--model', model, '--tools', '', '--safe-mode', '--no-session-persistence',
      '--system-prompt', SYSTEM], { cwd: tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], env: noKeyEnv() });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`claude exit ${code}: ${err.slice(0, 300)}`))));
    p.stdin.end(prompt);
  });
}

export async function askApi(prompt, model = API_MODEL, maxTokens = 8000) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  return j.content.map((c) => c.text || '').join('');
}

export function parseAnswer(text) {
  const a = text.indexOf('['), b = text.lastIndexOf(']');
  if (a < 0 || b < a) throw new Error('в ответе нет JSON-массива');
  return JSON.parse(text.slice(a, b + 1));
}

export const LIMIT_RE = /usage limit|limit reached|rate.?limit|429|quota|credit balance|out of (?:extra )?usage/i;

/** Игра размечена до Whisper в дырах (нет пометки w: 2), а в её субтитрах дыры — переразметить. */
function needsWhisper(seg) {
  const subs = readJSON(join(ROOT, '.cache/videos', seg.v, 'subs.json'), null);
  const [from, to] = gameWindow(seg);
  return coverage(subs, from, to) < 0.85 || holeSeconds(subs, from, to) >= MIN_HOLES;
}

export async function gameSpeeches(seg, game) {
  const transcript = await gameTranscript(seg, console.log);
  const [from, to] = gameWindow(seg);
  if (transcript.length < 500) throw new Error('пустая расшифровка');
  const prompt = buildPrompt(game.nicks, transcript);
  const ask = USE_API ? askApi : askCli;
  let lastErr;
  for (let k = 0; k < 2; k++) {
    try {
      return validateSpeeches(parseAnswer(await ask(prompt)), from, to);
    } catch (e) {
      lastErr = e;
      if (LIMIT_RE.test(e.message)) throw Object.assign(e, { limit: true });
      await new Promise((r) => setTimeout(r, 30000));
    }
  }
  throw lastErr;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const force = args.includes('--force');
  const limit = Number(opt('--limit')) || Infinity;
  const videos = readJSON(VIDEOS, { videos: {} }).videos;
  const db = readJSON(OUT, {});
  const games = new Map(loadGames({ all: args.includes('--all') }).map((g) => [g.id, g]));
  const todo = [];
  for (const [gid, seg] of bestSegments(videos)) {
    if (opt('--video') && seg.v !== opt('--video')) continue;
    if (opt('--game') && gid !== opt('--game')) continue;
    if (!games.has(gid)) continue; // игра fiim без --all
    if (speechesFor(db[gid], seg) && !force && (db[gid].w === 2 || !needsWhisper(seg))) continue;
    if (todo.length < limit) todo.push([gid, seg]);
  }
  console.log(`К разметке: ${todo.length} игр`);
  let k = 0, fails = 0, row = 0, stop = '';
  const worker = async () => {
    for (let job; !stop && (job = todo.shift()); ) {
      const [gid, seg] = job;
      const t0 = Date.now();
      try {
        const sp = await gameSpeeches(seg, games.get(gid));
        // Перечитываем файл перед записью: другой запуск мог дописать свои игры.
        const cur = readJSON(OUT, {});
        cur[gid] = db[gid] = { v: seg.v, a: seg.a, w: 2, s: sp };
        writeJSON(OUT, cur);
        await queueGame(gid, seg).catch((e) => console.log(`  ${gid}: не положил в очередь разбора: ${e.message}`)); // разбор сделает GitHub
        row = 0;
        console.log(`[${++k}] ${gid} (${seg.v}) → ${sp.length} речей [${Math.round((Date.now() - t0) / 1000)} с]`);
      } catch (e) {
        fails++;
        const model = !/субтитр|расшифровк|звук|whisper|ffmpeg/i.test(e.message);
        if (e.limit) stop = 'лимит подписки: ' + e.message.split('\n')[0].slice(0, 200);
        else if (model && ++row >= 3) stop = 'три ошибки модели подряд';
        console.log(`  ${gid} (${seg.v}) ошибка: ${e.message.split('\n')[0]}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Number(opt('--jobs')) || 3 }, worker));
  console.log(`Готово: ${k}, ошибок: ${fails}, всего игр с речами: ${Object.keys(db).length}`);
  // Звук (~200 МБ на видео) больше не нужен, когда все игры видео размечены по новой расшифровке.
  const left = new Set();
  for (const [gid, seg] of bestSegments(videos)) if (games.has(gid) && !(db[gid] && (db[gid].w === 2 || !needsWhisper(seg)))) left.add(seg.v);
  for (const v of Object.keys(videos)) if (!left.has(v)) dropAudio(v);
  if (stop) { console.log(`ПАУЗА: ${stop}`); process.exit(3); }
}
