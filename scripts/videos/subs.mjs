// Автосубтитры YouTube → .cache/videos/<id>/subs.json ([{t, text}]). Повторно не скачиваются.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdirSync, readFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, readJSON, writeJSON, parseVtt } from './lib.mjs';

const run = promisify(execFile);
const LANGS = ['uk-orig', 'ru-orig', 'uk', 'ru'];

// Несколько игр одного видео размечаются параллельно — субтитры качаем один раз на видео.
const inflight = new Map();
export function getSubs(id, opts) {
  if (!inflight.has(id)) inflight.set(id, fetchSubs(id, opts).finally(() => inflight.delete(id)));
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
      await run('yt-dlp', ['--no-update', '--skip-download', '--write-auto-subs', '--write-subs', '--sub-langs', LANGS.join(','),
        '--sub-format', 'vtt', '-o', join(dir, 'subs.%(ext)s'), `https://youtu.be/${id}`], { maxBuffer: 16 << 20 });
    } catch (e) {
      if (/429|Too Many/i.test(String(e.stderr || e.message)) && k < retries) {
        await new Promise((r) => setTimeout(r, 60000 * (k + 1)));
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
    if (k < retries) await new Promise((r) => setTimeout(r, 20000));
  }
  return null;
}
