// Своя расшифровка звука там, где субтитры YouTube молчат. Автосубтитры YouTube пропускают целые речи
// (16.10–18.11.2026: минута речи без единой строки, вместо неё «[сміх]»), поэтому:
//  - находим дыры в субтитрах по секундам (служебные строки вроде «[сміх]» речью не считаются);
//  - звук видео скачиваем один раз (только аудиодорожка, с паузой между видео, как для субтитров);
//  - дыры расшифровываем локально Whisper'ом (mlx, Apple Silicon), язык — свой для каждого куска;
//  - вставляем строки Whisper только в дыры: где YouTube расшифровал, его текст точнее.
// Кэш: .cache/videos/<id>/audio.*, whisper-<ключ>.json.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { ROOT, CACHE, readJSON, writeJSON } from './lib.mjs';

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
const MODEL = 'mlx-community/whisper-large-v3-turbo';
const PROMPT = 'Спортивная мафия, клуб Cappuccino. Час. Доброго ранку, місто. Выставляю игрока номер семь. Голосування. Шериф, дон, красные, черные.';
const PY = join(process.env.HOME, '.local/share/uv/tools/mlx-whisper/bin/python');
const GAP = 12; // секунд без строк речи — дыра
const AUDIO_PAUSE = 60e3; // между скачиваниями звука разных видео

/** Строка — не речь, а пометка автосубтитров: «[сміх]», «[оплески]», «>> [сопіння]». */
export const isNoise = (text) =>
  !String(text)
    .replace(/>>/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();

/** Доля минут отрезка [from, to], в которых есть хотя бы одна строка речи (0..1). */
export function coverage(lines, from, to) {
  const bins = Math.max(1, Math.ceil((to - from) / 60));
  const hit = new Set((lines || []).filter((l) => l.t >= from && l.t < to && !isNoise(l.text)).map((l) => Math.floor((l.t - from) / 60)));
  return hit.size / bins;
}

/** Дыры в речи: отрезки [a, b] длиннее GAP секунд внутри [from, to], где нет ни одной строки речи. */
export function gaps(lines, from, to, min = GAP) {
  const ts = (lines || [])
    .filter((l) => l.t >= from && l.t <= to && !isNoise(l.text))
    .map((l) => l.t)
    .sort((a, b) => a - b);
  const pts = [from - 3, ...ts, to]; // −3: строка у начала окна покрывает и пару секунд до себя
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] + 3,
      b = pts[i]; // строка субтитров звучит ~3 с после своего времени
    if (b - a >= min) out.push([Math.max(from, a), b]);
  }
  return out;
}

/** Убирает зацикливание Whisper: «я б що згорел, ну я б що згорел, ну я б що згорел…» → один раз. */
export function dedupe(text) {
  let s = String(text);
  for (let k = 0; k < 3; k++) s = s.replace(/(.{3,60}?)(?:[\s,.;…-]*\1){2,}/gu, '$1');
  return s.trim();
}

// Галлюцинации Whisper на тишине и шуме: титры, «спасибо за просмотр», подписи субтитровщиков.
const JUNK =
  /^(?:thank you|thanks for watching|продолжение следует|спасибо за (?:внимание|просмотр)|дякую за (?:увагу|перегляд)|підписуйтесь|подписывайтесь|субтитры (?:сделал|создавал|делал)|редактор субтитров|корректор|dimatorzok|amara\.org)/iu;

/** Убирает мусор Whisper: титры-галлюцинации, строки без букв, ту же строку подряд. */
export function clean(lines) {
  const out = [];
  for (const l of lines) {
    const text = dedupe(l.text);
    if (!/\p{L}{2}/u.test(text) || /(\p{L})\1{5,}/u.test(text.toLowerCase()) || JUNK.test(text.replace(/^[\s.,!?…-]+/, ''))) continue;
    if (out.length && out.at(-1).text === text) continue;
    out.push({ t: l.t, text });
  }
  return out;
}

/** Субтитры YouTube + строки Whisper в дырах (по времени). */
export function merge(subs, extra) {
  return [...(subs || []), ...extra].sort((a, b) => a.t - b.t);
}

let lastAudio = 0;
async function audioFile(id) {
  const dir = join(CACHE, id);
  mkdirSync(dir, { recursive: true });
  const have = () => readdirSync(dir).find((f) => /^audio\.(m4a|webm|opus|mp3)$/.test(f));
  // Скачивание могло оборваться (процесс остановили) — неполный файл качаем заново.
  if (have()) {
    const want = readJSON(join(ROOT, 'data', 'videos.json'), { videos: {} }).videos[id]?.dur || 0;
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(dir, have())]).catch(() => ({
      stdout: '0',
    }));
    if (!want || Number(stdout) >= want - 120) return join(dir, have());
    console.log(`  звук ${id}: файл неполный (${Math.round(Number(stdout) / 60)} из ${Math.round(want / 60)} мин), качаю заново`);
    rmSync(join(dir, have()), { force: true });
  }
  for (let k = 0; k < 3; k++) {
    const wait = lastAudio + AUDIO_PAUSE - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAudio = Date.now();
    try {
      await run(
        'yt-dlp',
        ['--no-update', '--sleep-requests', '3', '-f', 'bestaudio[ext=m4a]/bestaudio', '-o', join(dir, 'audio.%(ext)s'), `https://youtu.be/${id}`],
        { maxBuffer: 16 << 20 },
      );
    } catch (e) {
      if (/429|Too Many|not a bot|Sign in/i.test(String(e.stderr || e.message))) {
        const min = 15 * 2 ** k;
        console.log(`  звук ${id}: YouTube ограничил запросы, жду ${min} мин`);
        await new Promise((r) => setTimeout(r, min * 60000));
        continue;
      }
      throw new Error(
        'не удалось скачать звук: ' +
          String(e.stderr || e.message)
            .split('\n')
            .filter(Boolean)
            .pop(),
      );
    }
    if (have()) return join(dir, have());
  }
  throw new Error('не удалось скачать звук');
}

// По одной тяжёлой операции за раз: скачивание звука и расшифровка не идут параллельно.
let queue = Promise.resolve();
const serial = (fn) => {
  const p = queue.then(fn);
  queue = p.catch(() => {});
  return p;
};

/** Расшифровка кусков [[a, b], …] видео → [{t, text}] с абсолютным временем видео. */
export function transcribe(id, clips) {
  clips = clips.map(([a, b]) => [Math.max(0, Math.floor(a)), Math.ceil(b)]).filter(([a, b]) => b - a >= 2);
  if (!clips.length) return Promise.resolve([]);
  const spec = clips.map(([a, b]) => `${a}-${b}`).join(',');
  const key = createHash('sha1').update(`${MODEL}|auto|v2|${spec}`).digest('hex').slice(0, 12);
  const file = join(CACHE, id, `whisper-${key}.json`);
  const cached = readJSON(file, null);
  if (cached) return Promise.resolve(clean(cached));
  // Только из кэша (сохранение расшифровок): не качать звук и не запускать Whisper.
  if (process.env.VIDEOS_CACHE_ONLY) return Promise.reject(new Error('нет расшифровки Whisper в кэше'));
  return serial(async () => {
    const audio = await audioFile(id);
    const { stdout } = await run(PY, [join(HERE, 'whisper_clips.py'), audio, MODEL, PROMPT, spec], { maxBuffer: 64 << 20, timeout: 3 * 3600e3 });
    const lines = clean(JSON.parse(stdout));
    writeJSON(file, lines);
    return lines;
  });
}

/** Звук больше не нужен, когда все игры видео размечены. */
export function dropAudio(id) {
  const dir = join(CACHE, id);
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) if (/^audio\./.test(f)) rmSync(join(dir, f), { force: true });
}
