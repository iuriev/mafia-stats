// Своя расшифровка звука, когда субтитров YouTube нет или они не покрывают игру (обрываются, начинаются поздно).
// Звук видео скачивается один раз (только аудиодорожка, с паузами yt-dlp), отрезок игры расшифровывается
// локально через mlx_whisper (Apple Silicon). Кэш: .cache/videos/<id>/audio.*, whisper-<from>-<to>.json.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync, rmSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, readJSON, writeJSON } from './lib.mjs';

const run = promisify(execFile);
const MODEL = 'mlx-community/whisper-large-v3-turbo';
const PROMPT = 'Спортивна мафія, клуб Cappuccino. Час. Доброго ранку, місто. Виставляю гравця номер сім. Голосування. Шериф, дон, червоні, чорні.';

// По одной тяжёлой операции за раз: скачивание звука и расшифровка не идут параллельно.
let queue = Promise.resolve();
const serial = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

/** Доля минут отрезка [from, to], в которых есть хотя бы одна строка субтитров (0..1). */
export function coverage(lines, from, to) {
  const bins = Math.max(1, Math.ceil((to - from) / 60));
  const hit = new Set((lines || []).filter((l) => l.t >= from && l.t < to).map((l) => Math.floor((l.t - from) / 60)));
  return hit.size / bins;
}

async function audioFile(id) {
  const dir = join(CACHE, id);
  mkdirSync(dir, { recursive: true });
  const have = () => readdirSync(dir).find((f) => /^audio\.(m4a|webm|opus|mp3)$/.test(f));
  if (have()) return join(dir, have());
  for (let k = 0; k < 3; k++) {
    try {
      await run('yt-dlp', ['--no-update', '--sleep-requests', '3', '-f', 'bestaudio[ext=m4a]/bestaudio', '-o', join(dir, 'audio.%(ext)s'), `https://youtu.be/${id}`], { maxBuffer: 16 << 20 });
    } catch (e) {
      if (/429|Too Many|not a bot|Sign in/i.test(String(e.stderr || e.message))) {
        const min = 15 * 2 ** k;
        console.log(`  звук ${id}: YouTube ограничил запросы, жду ${min} мин`);
        await new Promise((r) => setTimeout(r, min * 60000));
        continue;
      }
      throw new Error('не удалось скачать звук: ' + String(e.stderr || e.message).split('\n').filter(Boolean).pop());
    }
    if (have()) return join(dir, have());
  }
  throw new Error('не удалось скачать звук');
}

/** Расшифровка отрезка [from, to] видео → [{t, text}] с абсолютным временем видео. */
export function transcribe(id, from, to) {
  from = Math.floor(from); to = Math.ceil(to);
  const dir = join(CACHE, id);
  const file = join(dir, `whisper-${from}-${to}.json`);
  const cached = readJSON(file, null);
  if (cached) return Promise.resolve(cached);
  return serial(async () => {
    const audio = await audioFile(id);
    const wav = join(dir, `seg-${from}.wav`);
    await run('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(from), '-to', String(to), '-i', audio, '-ac', '1', '-ar', '16000', wav]);
    const name = `w-${from}`;
    try {
      await run('mlx_whisper', [wav, '--model', MODEL, '--language', 'uk', '--output-format', 'json', '--output-dir', dir, '--output-name', name,
        '--condition-on-previous-text', 'False', '--initial-prompt', PROMPT, '--verbose', 'False'], { maxBuffer: 64 << 20, timeout: 3 * 3600e3 });
      const j = JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'));
      const lines = (j.segments || []).map((s) => ({ t: Math.round(from + s.start), text: String(s.text || '').trim() })).filter((l) => l.text);
      writeJSON(file, lines);
      return lines;
    } finally {
      rmSync(wav, { force: true });
      rmSync(join(dir, name + '.json'), { force: true });
    }
  });
}

/** Звук больше не нужен, когда все игры видео размечены. */
export function dropAudio(id) {
  const dir = join(CACHE, id);
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) if (/^audio\./.test(f)) rmSync(join(dir, f), { force: true });
}
