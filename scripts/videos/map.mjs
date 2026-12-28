// Видео канала → игры сайта с таймкодами начала и конца. Пишет data/videos.json.
// Запуск: node scripts/videos/map.mjs [--video ID] [--limit N] [--jobs 1] [--force] [--all — вместе с архивом fiim]
// Готовые видео пропускаются; запись с "manual": true не трогается никогда (ручные исправления).
import { execFile } from 'node:child_process';
import { rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { CACHE, ROOT, FROM, readJSON, writeJSON } from './lib.mjs';
import { matchSegments, labelSample } from './match.mjs';
import { sampleFrames } from './frames.mjs';

const run = promisify(execFile);
const OUT = join(ROOT, 'data', 'videos.json');
const STEP = 150; // шаг грубой выборки кадров, с
const PRECISION = 20; // точность границы игры, с

/** Игры сайта: {id, no, date, nicks[10]}. По умолчанию только imafia; fiim — с all=true. */
export function loadGames({ all = false } = {}) {
  const f = readJSON(join(ROOT, 'data', 'fiim.json'));
  const im = readJSON(join(ROOT, 'data', 'imafia.json'));
  const nick = (v) => (v < 0 ? f.nicks[-v - 1] : im.players[v]) ?? '';
  const games = [];
  if (all) for (const g of f.games) games.push({ id: g.id, no: null, date: g.date, nicks: g.seats.map((s) => nick(s[0])) });
  for (const g of im.games)
    games.push({
      id: g.id,
      no: g.kind === 'c' || g.kind === 't' ? g.no : null,
      date: g.date,
      nicks: g.seats.map((s) => nick(s[0])),
      fk: g.seats.map((s) => !!s[4]),
    });
  return games;
}

const shift = (date, d) => new Date(Date.parse(date + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);

async function embeddable(id) {
  try {
    const { stdout } = await run('yt-dlp', ['--no-update', '--skip-download', '--print', '%(playable_in_embed)s', `https://youtu.be/${id}`]);
    return stdout.trim() !== 'False';
  } catch {
    return true;
  }
}

/** Граница игры gid между кадрами a и b бинарным поиском; inA — кадр a внутри игры (ищем конец), иначе ищем начало. */
async function edge(id, a, b, gid, cands, inA) {
  while (b - a > PRECISION) {
    const mid = Math.round((a + b) / 2);
    const [x] = await sampleFrames(id, [mid]);
    if ((labelSample(x, cands) === gid) === inA) a = mid;
    else b = mid;
  }
  return inA ? a : b;
}

/**
 * Дыры, где плашка не читалась (её не было или OCR не справился):
 *  • начало игры сдвигаем назад до 10 мин, если кадр перед ней — не чужая игра;
 *  • если до первой игры ≥25 мин нераспознанных кадров, а игра с номером на 1 меньше есть на эту дату
 *    и не найдена в видео, — считаем, что это она (16.10.2026: игра 89 шла без плашек).
 *    Только если в этот день одна трансляция: при двух столах номера игр чередуются.
 */
export function fillGaps(out, samples, cands, _dur, { guess = true } = {}) {
  const lab = (t) => {
    const s = samples.find((x) => x.t === t);
    return s ? labelSample(s, cands) : null;
  };
  out.sort((a, b) => a[1] - b[1]);
  const first = out[0];
  if (first && guess) {
    const no = Number(cands.find((c) => c.id === first[0])?.no);
    const prev = cands.find((c) => c.no != null && Number(c.no) === no - 1);
    const gap = samples.filter((x) => x.t < first[1]);
    if (prev && !out.some((o) => o[0] === prev.id) && first[1] >= 1500 && gap.every((x) => !lab(x.t))) {
      out.unshift([prev.id, Math.min(60, first[1]), first[1]]);
    }
  }
  out.forEach((seg, i) => {
    const lo = i ? out[i - 1][2] : 0;
    const before = samples.filter((x) => x.t < seg[1] && x.t >= Math.max(lo, seg[1] - 600));
    if (before.length && before.every((x) => !lab(x.t))) seg[1] = Math.min(...before.map((x) => x.t));
  });
  return out;
}

/**
 * Запись свежего эфира ещё не готова: YouTube какое-то время после конца трансляции не отдаёт кадры
 * (ни одного кадра или пустые, без единой надписи). Только для видео не старше двух дней — у старых
 * пустые кадры значат «не наша раскладка», а не «ещё не готово».
 */
export function notReadyYet(samples, date, today = new Date().toISOString().slice(0, 10)) {
  const blank = (s) => !s.top && !s.no && !(s.nicks ?? []).some(Boolean);
  return !!date && date >= shift(today, -2) && samples.every(blank);
}

const RETRY_DAYS = 14;

/**
 * Разобрать готовое видео ещё раз? Только два временных случая: трансляция шла (длина 0) или игр этого вечера
 * ещё не было на сайте. Второй — лишь пока видео свежее: игры доезжают на imafia за часы, а турнир, которого
 * на сайте нет вовсе (16.08.2026), иначе брался бы заново при каждом запуске и переписывал дату обновления базы.
 */
export function shouldRetry(old, today = new Date().toISOString().slice(0, 10)) {
  if (!old) return false;
  if (old.note === 'короткое видео' && !old.dur) return true;
  return old.note === 'нет игр на эту дату' && !!old.date && old.date >= shift(today, -RETRY_DAYS);
}

export async function mapVideo(v, games, { single = true } = {}) {
  const cands = games.filter((g) => g.date >= shift(v.date, -1) && g.date <= shift(v.date, 1));
  if (!cands.length) return { title: v.title, date: v.date, dur: v.dur, embed: true, games: [], note: 'нет игр на эту дату' };
  const times = [];
  for (let t = 60; t < v.dur - 20; t += STEP) times.push(t);
  // Сначала редкие кадры: если ни один не похож на игру сайта (турнир, другой клуб) — дальше не смотрим.
  const probe = times.filter((_, i) => i % 4 === 0);
  const probed = await sampleFrames(v.id, probe);
  if (notReadyYet(probed, v.date)) {
    // Не записывать «0 игр»: такое видео больше не разбиралось бы. Кэш пустых кадров — тоже долой.
    rmSync(join(CACHE, v.id), { recursive: true, force: true });
    throw new Error('запись эфира ещё не готова (кадры пустые) — разберу в следующий раз');
  }
  if (!probed.some((s) => labelSample(s, cands))) {
    return { title: v.title, date: v.date, dur: v.dur, embed: true, games: [], note: 'на кадрах нет игр сайта' };
  }
  const samples = await sampleFrames(v.id, times);
  const segs = matchSegments(samples, cands);
  // Уточнить начало и конец каждой игры.
  const out = [];
  for (const [gid, s, e] of segs) {
    const i = times.indexOf(s),
      j = times.indexOf(e);
    const prev = i > 0 ? times[i - 1] : Math.max(0, s - STEP);
    const next = j < times.length - 1 ? times[j + 1] : Math.min(v.dur, e + STEP);
    const start = await edge(v.id, prev, s, gid, cands, false);
    const end = await edge(v.id, e, next, gid, cands, true);
    out.push([gid, start, end]);
  }
  fillGaps(out, samples, cands, v.dur, { guess: single });
  return { title: v.title, date: v.date, dur: v.dur, embed: await embeddable(v.id), games: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : null;
  };
  const force = args.includes('--force');
  const all = args.includes('--all');
  const limit = Number(opt('--limit')) || Infinity;
  const only = opt('--video');
  const channel = readJSON(join(CACHE, 'channel.json'));
  if (!channel) {
    console.error('Нет списка видео: сначала node scripts/videos/list.mjs');
    process.exit(1);
  }
  const db = readJSON(OUT, { updated: null, videos: {} });
  const games = loadGames({ all });
  const todo = [];
  for (const v of channel) {
    if (only && v.id !== only) continue;
    const old = db.videos[v.id];
    const retry = shouldRetry(old);
    if (old?.manual || (old && !force && !retry)) continue;
    if (v.date && v.date < FROM && !all) continue; // архив fiim не разбираем
    if (v.date && !v.dur) {
      delete db.videos[v.id];
      continue;
    } // трансляция ещё идёт — разберём, когда закончится
    if (!v.date || v.dur < 600) {
      db.videos[v.id] = { title: v.title, date: v.date, dur: v.dur, embed: true, games: [], note: v.date ? 'короткое видео' : 'нет даты в названии' };
      continue;
    }
    if (todo.length < limit) todo.push(v);
  }
  console.log(`К обработке: ${todo.length} видео`);
  let k = 0;
  const worker = async () => {
    for (let v; (v = todo.shift()); ) {
      const t0 = Date.now();
      try {
        const single = channel.filter((x) => x.date === v.date && x.dur >= 600).length === 1;
        db.videos[v.id] = await mapVideo(v, games, { single });
      } catch (e) {
        console.log(`  ${v.id} ошибка: ${e.message.split('\n')[0]}`);
        continue;
      }
      const r = db.videos[v.id];
      console.log(
        `[${++k}] ${v.id} ${v.date} «${v.title}» → ${r.games.length} игр${r.note ? ' (' + r.note + ')' : ''}${r.embed ? '' : ', без встраивания'} [${Math.round((Date.now() - t0) / 1000)} с]`,
      );
      db.updated = new Date().toISOString();
      writeJSON(OUT, db, true);
    }
  };
  await Promise.all(Array.from({ length: Number(opt('--jobs')) || 1 }, worker));
  writeJSON(OUT, db, true);
  const rows = Object.values(db.videos);
  console.log(`Итого видео: ${rows.length}, с играми: ${rows.filter((x) => x.games.length).length}, игр: ${rows.reduce((a, x) => a + x.games.length, 0)}`);
}
