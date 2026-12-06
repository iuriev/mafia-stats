// Кадры видео → номер игры с плашки и ники по слотам. Только macOS (OCR через Apple Vision, scripts/videos/ocr.swift).
// Кадры берутся прямо из потока YouTube (ffmpeg -ss по ссылке), видео целиком не скачивается.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { CACHE, ROOT, readJSON, writeJSON } from './lib.mjs';

const run = promisify(execFile);
const OCR = join(ROOT, '.cache', 'ocr');

function ensureOcr() {
  if (!existsSync(OCR)) execFileSync('swiftc', ['-O', join(ROOT, 'scripts/videos/ocr.swift'), '-o', OCR], { stdio: 'inherit' });
}

const urls = new Map();
async function streamUrl(id) {
  const c = urls.get(id);
  if (c && Date.now() - c.at < 3 * 3600e3) return c.url;
  const { stdout } = await run('yt-dlp', ['--no-update', '-f', 'bv*[height<=720][height>=480]/bv*[height<=720]/b', '-g', `https://youtu.be/${id}`], {
    maxBuffer: 1 << 20,
  });
  const url = stdout.trim().split('\n')[0];
  urls.set(id, { url, at: Date.now() });
  return url;
}

// Центры плашек по слотам (доля ширины кадра): клубная раскладка imafia и старая fiim.
const LAYOUTS = [
  [0.105, 0.088],
  [0.055, 0.1],
];
function bySlots(items, [a, d]) {
  const nicks = Array(10).fill(null);
  for (const it of items) {
    const slot = Math.round((it.x + it.w / 2 - a) / d);
    if (slot < 0 || slot > 9) continue;
    const t = it.t.replace(/^\s*[•.,]?\s*\d{1,2}\s+/, '').trim();
    if (t.length >= 2 && !nicks[slot]) nicks[slot] = t;
  }
  return nicks;
}

export function parseOcr(top, bottom) {
  const topText = top.map((i) => i.t).join(' ');
  const m = topText.match(/(?:Гра|Игра|rpa|Fpa|Ігра)\s*(\d{1,4})/i) || topText.match(/\|\s*\S*\s*(\d{1,4})\b/);
  const items = bottom.filter((i) => i.h > 0.15);
  const [nicks, ...alt] = LAYOUTS.map((l) => bySlots(items, l));
  return { no: m ? +m[1] : null, nicks, alt, top: topText };
}

async function grab(url, t, file, retries = 2) {
  for (let k = 0; k <= retries; k++) {
    try {
      await run(
        'ffmpeg',
        [
          '-loglevel',
          'error',
          '-y',
          '-ss',
          String(t),
          '-i',
          url,
          '-filter_complex',
          'split=2[a][b];[a]crop=iw*0.3:ih*0.1:iw*0.7:0,scale=iw*3:-1:flags=lanczos[top];[b]crop=iw:ih*0.06:0:ih*0.935,scale=iw*3:-1:flags=lanczos[bot]',
          '-map',
          '[top]',
          '-frames:v',
          '1',
          '-update',
          '1',
          file + '_top.png',
          '-map',
          '[bot]',
          '-frames:v',
          '1',
          '-update',
          '1',
          file + '_bot.png',
        ],
        { timeout: 60000 },
      );
      return true;
    } catch {
      /* повтор */
    }
  }
  return false;
}

function ocrFiles(files) {
  if (!files.length) return new Map();
  const out = execFileSync(OCR, files, { encoding: 'utf8', maxBuffer: 64 << 20 });
  return new Map(
    out
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const o = JSON.parse(l);
        return [o.file, o.items];
      }),
  );
}

/** Кадры в моменты times (секунды) → [{t, no, nicks, alt}]; результат кэшируется в .cache/videos/<id>/ocr.json. */
export async function sampleFrames(id, times, { parallel = 2 } = {}) {
  ensureOcr();
  const dir = join(CACHE, id);
  const cacheFile = join(dir, 'ocr.json');
  const cache = readJSON(cacheFile, {});
  const need = [...new Set(times.map((t) => Math.round(t)))].filter((t) => !(t in cache));
  if (need.length) {
    const tmp = join(dir, 'frames');
    mkdirSync(tmp, { recursive: true });
    let url = await streamUrl(id);
    const done = [];
    for (let i = 0; i < need.length; i += parallel) {
      const chunk = need.slice(i, i + parallel);
      const ok = await Promise.all(chunk.map((t) => grab(url, t, join(tmp, String(t)))));
      if (ok.some((x) => !x)) {
        urls.delete(id);
        url = await streamUrl(id);
      }
      chunk.forEach((t, k) => ok[k] && done.push(t));
    }
    const res = ocrFiles(done.flatMap((t) => [join(tmp, t + '_top.png'), join(tmp, t + '_bot.png')]));
    for (const t of done) {
      cache[t] = parseOcr(res.get(join(tmp, t + '_top.png')) || [], res.get(join(tmp, t + '_bot.png')) || []);
    }
    rmSync(tmp, { recursive: true, force: true });
    writeJSON(cacheFile, cache);
  }
  return times.map((t) => ({ t: Math.round(t), ...(cache[Math.round(t)] || {}) }));
}
