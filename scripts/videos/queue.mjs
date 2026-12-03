// Очередь на разбор для GitHub Actions: YouTube не отдаёт субтитры серверам GitHub, поэтому ноутбук
// после разметки речей кладёт расшифровку игры в data/analysis-queue/<gameId>.json, а workflow
// analysis.yml разбирает её через Claude API и удаляет файл. Расшифровки в git не копятся.
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, CACHE, readJSON, writeJSON, sliceSubs } from './lib.mjs';
import { getSubs } from './subs.mjs';
import { coverage } from './whisper.mjs';

export const QUEUE = join(ROOT, 'data', 'analysis-queue');
const file = (gid) => join(QUEUE, `${gid}.json`);

/**
 * Расшифровка отрезка игры (с запасом, но без соседних игр) — та же, по которой размечены речи:
 * субтитры YouTube, а если они почти не покрывают игру — готовая расшифровка Whisper из кэша (звук заново не качаем).
 */
export async function transcriptFor(seg) {
  let subs = null;
  try { subs = await getSubs(seg.v); } catch { /* нет субтитров */ }
  const from = Math.max(seg.prevEnd, seg.a - 30), to = Math.min(seg.nextStart, seg.b + 90);
  if (coverage(subs, from, to) < 0.85) {
    const w = readJSON(join(CACHE, seg.v, `whisper-${Math.floor(from)}-${Math.ceil(to)}.json`), null);
    if (w) subs = w;
  }
  if (!subs) throw new Error('нет субтитров и расшифровки Whisper');
  return sliceSubs(subs, from, to);
}

/** Расшифровка из очереди, если она для того же отрезка видео; иначе null. */
export function queued(gid, seg) {
  const q = readJSON(file(gid), null);
  return q && q.v === seg.v && q.a === seg.a ? q.text : null;
}

export async function queueGame(gid, seg) {
  writeJSON(file(gid), { v: seg.v, a: seg.a, text: await transcriptFor(seg) });
}

export function dropQueued(gid) {
  if (existsSync(file(gid))) rmSync(file(gid));
}
