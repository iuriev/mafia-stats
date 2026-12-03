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
const GAP = 180000; // 3 мин + случайная добавка до 2 мин — чтобы не попасть под бан YouTube
const inflight = new Map();
let queue = Promise.resolve(), lastAt = 0;
export function getSubs(id, opts) {
  const cached = readJSON(join(CACHE, id, 'subs.json'), null);
  if (cached) return Promise.resolve(cached);
  if (!inflight.has(id)) {
    const job = queue.then(async () => {
      const wait = lastAt + GAP + Math.random() * 120000 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try { return await fetchSubs(id, opts); } finally { lastAt = Date.now(); }
    });
    queue = job.catch(() => {});
    inflight.set(id, job.finally(() => inflight.delete(id)));
  }
  return inflight.get(id);
}

async function fetchSubs(id, { retries = 4 } = {}) {
  const dir = join(CACHE, id);
  const file = join(dir, 'subs.json');
  const cached = readJSON(file, null);
  if (cached) return cached;
  mkdirSync(dir, { recursive: true });
  for (let k = 0; k <= retries; k++) {
    try {
      await run('yt-dlp', ['--no-update', '--sleep-requests', '3', '--sleep-subtitles', '10', '--skip-download', '--write-auto-subs', '--write-subs', '--sub-langs', LANGS.join(','),
        '--sub-format', 'vtt', '-o', join(dir, 'subs.%(ext)s'), `https://youtu.be/${id}`], { maxBuffer: 16 << 20 });
    } catch (e) {
      if (/429|Too Many/i.test(String(e.stderr || e.message)) && k < retries) {
        await new Promise((r) => setTimeout(r, 5 * 60000 * (k + 1))); // 429 — ждём 5, 10, 15… минут
        continue;
      }
    }
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.vtt')) : [];
    const pick = LANGS.map((l) => files.find((f) => f === `subs.${l}.vtt`)).find(Boolean);
    if (pick) {
      const lines = parseVtt(readFileSync(join(dir, pick), 'utf8'));
      for (const f of files) rmSync(join(dir, f));
      writeJSON(file, lines);
      return lines;
    }
    if (k < retries) await new Promise((r) => setTimeout(r, 120000));
  }
  return null;
}
