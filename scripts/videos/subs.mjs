// Автосубтитры YouTube → .cache/videos/<id>/subs.json ([{t, text}]). Повторно не скачиваются.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdirSync, readFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, readJSON, writeJSON, parseVtt } from './lib.mjs';

const run = promisify(execFile);
const LANGS = ['uk-orig', 'ru-orig', 'uk', 'ru'];

// Бережно к YouTube: субтитры качаем один раз на видео, строго по одному видео за раз
// и не чаще раза в GAP мс; yt-dlp ещё и сам делает паузы между запросами.
const GAP = 20000; // 20–25 с между видео (случайная добавка до 5 с); при 429 — длинные паузы ниже
const inflight = new Map();
let queue = Promise.resolve(),
  lastAt = 0;
export function getSubs(id, opts) {
  const cached = readJSON(join(CACHE, id, 'subs.json'), null);
  if (cached) return Promise.resolve(cached);
  if (!inflight.has(id)) {
    const job = queue.then(async () => {
      const wait = lastAt + GAP + Math.random() * 5000 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        return await fetchSubs(id, opts);
      } finally {
        lastAt = Date.now();
      }
    });
    queue = job.catch(() => {});
    inflight.set(
      id,
      job.finally(() => inflight.delete(id)),
    );
  }
  return inflight.get(id);
}

async function fetchSubs(id, { retries = 3 } = {}) {
  const dir = join(CACHE, id);
  const file = join(dir, 'subs.json');
  const cached = readJSON(file, null);
  if (cached) return cached;
  mkdirSync(dir, { recursive: true });
  // Уже скачанный файл не качаем заново (например, если прошлый запуск получил 429 на другом языке).
  const take = () => {
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.vtt')) : [];
    const pick = LANGS.map((l) => files.find((f) => f === `subs.${l}.vtt`)).find(Boolean);
    if (!pick) return null;
    const lines = parseVtt(readFileSync(join(dir, pick), 'utf8'));
    for (const f of files) rmSync(join(dir, f));
    writeJSON(file, lines);
    return lines;
  };
  // Сначала только оригинальные автосубтитры (один-два запроса), переводные — только если их нет.
  const sets = [LANGS.filter((l) => l.endsWith('-orig')), LANGS.filter((l) => !l.endsWith('-orig'))];
  for (let k = 0, set = 0; k <= retries && set < sets.length; k++) {
    let busy = false;
    const got = take();
    if (got) return got;
    try {
      await run(
        'yt-dlp',
        [
          '--no-update',
          '--sleep-requests',
          '3',
          '--sleep-subtitles',
          '10',
          '--skip-download',
          '--write-auto-subs',
          '--write-subs',
          '--sub-langs',
          sets[set].join(','),
          '--sub-format',
          'vtt',
          '-o',
          join(dir, 'subs.%(ext)s'),
          `https://youtu.be/${id}`,
        ],
        { maxBuffer: 16 << 20 },
      );
    } catch (e) {
      busy = /429|Too Many|not a bot|Sign in/i.test(String(e.stderr || e.message));
    }
    const lines = take();
    if (lines) return lines;
    if (busy) {
      const min = 15 * 2 ** k; // YouTube просит притормозить — ждём 15, 30, 60 минут, ничего не запрашивая
      console.log(`  субтитры ${id}: YouTube ограничил запросы (429), жду ${min} мин`);
      await new Promise((r) => setTimeout(r, min * 60000));
    } else set++; // запрос прошёл, но таких субтитров нет — пробуем переводные
  }
  return null;
}
