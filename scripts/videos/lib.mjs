// Общие функции разбора видео канала клуба: даты из названий, субтитры, проверка речей.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CACHE = join(ROOT, '.cache', 'videos');
/** С какой даты разбираем видео: игры imafia (архив fiim не разбираем). */
export const FROM = '2026-08-14';
export const CHANNEL = 'https://www.youtube.com/@CappuccinoMafiaClub/streams';

export const readJSON = (p, def) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : def);
export function writeJSON(p, v, pretty = false) {
  mkdirSync(dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(v, null, pretty ? 1 : 0) + '\n');
  renameSync(tmp, p); // атомарно: читатель никогда не увидит недописанный файл
}

/**
 * Одна запись на игру: если игра попала в несколько видео (трансляция разбита на части), берём самый длинный отрезок.
 * videos: { [videoId]: {games: [[gid, start, end]]} } → Map gid → {v, a, b, prevEnd, nextStart}
 * (prevEnd/nextStart — границы соседних игр в том же видео, чтобы расшифровка не захватывала чужие речи).
 */
export function bestSegments(videos) {
  const best = new Map();
  for (const [v, x] of Object.entries(videos)) {
    const gs = [...x.games].sort((p, q) => p[1] - q[1]);
    gs.forEach(([gid, a, b], i) => {
      const cur = best.get(gid);
      if (cur && cur.b - cur.a >= b - a) return;
      best.set(gid, { v, a, b, prevEnd: i ? gs[i - 1][2] : 0, nextStart: i < gs.length - 1 ? gs[i + 1][1] : Infinity });
    });
  }
  return best;
}

/** Речи из data/speeches.json, если они размечены по тому же видео и отрезку; иначе null (надо переразметить). */
export function speechesFor(entry, seg) {
  if (!entry) return null;
  if (Array.isArray(entry)) return entry; // старый формат (первые игры, одно видео на игру)
  return entry.v === seg.v && entry.a === seg.a ? entry.s : null;
}

const pad = (n) => String(n).padStart(2, '0');

/** Дата из названия ролика: «2.12..2026 …», «03.12.25 …», «Фінал літа 20.09.26 …». Без года — {md:'MM-DD'}. */
export function parseTitleDate(title) {
  const m = title.match(/(?<!\d)(\d{1,2})\.(\d{1,2})\.{1,2}(\d{4}|\d{2})(?!\d)/);
  if (m) {
    const [, d, mo, y] = m;
    const yy = y.length === 2 ? 2000 + +y : +y;
    if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
    return `${yy}-${pad(mo)}-${pad(d)}`;
  }
  return null;
}

/** День и месяц без года («22.11 фанки») — 'MM-DD' или null. */
export function parseTitleDayMonth(title) {
  const m = title.match(/(?<![\d.])(\d{1,2})\.(\d{1,2})(?![\d.])/);
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return null;
  return `${pad(m[2])}-${pad(m[1])}`;
}

/** Номер стола из названия: «Стіл 2» → 2. */
export function tableFromTitle(title) {
  const m = title.match(/ст[іi]л\s*(\d)/i);
  return m ? +m[1] : null;
}

/** Строки субтитров: [{t:секунды, text}] → «[м:сс] текст» на отрезке [start, end]. */
export function sliceSubs(lines, start, end) {
  return lines
    .filter((l) => l.t >= start && l.t <= end)
    .map((l) => `[${fmtTime(l.t)}] ${l.text}`)
    .join('\n');
}

export function fmtTime(s) {
  s = Math.round(s);
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
}

export function parseTime(str) {
  const p = String(str).trim().split(':').map(Number);
  if (p.some((n) => !Number.isFinite(n))) return NaN;
  return p.reduce((a, n) => a * 60 + n, 0);
}

const KINDS = new Set(['day', 'split', 'last', 'other']);
const WHY = new Set(['night', 'vote', 'other']);

/** Проверка ответа модели: оставляет речи со слотом 1–10 и временем внутри игры. */
export function validateSpeeches(raw, gameStart, gameEnd) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const slot = Number(r.slot);
    const start = typeof r.start === 'number' ? r.start : parseTime(r.start);
    let end = typeof r.end === 'number' ? r.end : parseTime(r.end);
    if (!Number.isInteger(slot) || slot < 1 || slot > 10) continue;
    if (!Number.isFinite(start) || start < gameStart - 5 || start > gameEnd + 5) continue;
    if (!Number.isFinite(end) || end < start) end = start + 60;
    const text = String(r.text || '').trim();
    if (!text) continue;
    const kind = KINDS.has(r.kind) ? r.kind : 'other';
    const alive = Number(r.alive);
    const row = [slot, Math.round(start), Math.round(Math.min(end, gameEnd + 5)), kind, text];
    // Этап: сколько игроков за столом (10 — «в 0», первый день), для последнего слова — почему ушёл.
    if (Number.isInteger(alive) && alive >= 2 && alive <= 10) row.push(alive, kind === 'last' && WHY.has(r.why) ? r.why : '');
    out.push(row);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

/** Авто-субтитры YouTube (vtt) → [{t, text}] без «бегущих» повторов. */
export function parseVtt(vtt) {
  const out = [];
  let prev = '';
  for (const blk of vtt.split(/\n\n+/)) {
    const m = blk.match(/(\d+):(\d\d):(\d\d)\.\d+ -->/);
    if (!m) continue;
    const lines = blk
      .split('\n')
      .filter((l) => l.trim() && !l.includes('-->'))
      .map((l) =>
        l
          .replace(/<[^>]+>/g, '')
          .replace(/&gt;/g, '>')
          .replace(/&lt;/g, '<')
          .replace(/&amp;/g, '&')
          .trim(),
      )
      .filter(Boolean);
    if (!lines.length) continue;
    const text = lines[lines.length - 1];
    if (text === prev) continue;
    prev = text;
    out.push({ t: +m[1] * 3600 + +m[2] * 60 + +m[3], text });
  }
  return out;
}
