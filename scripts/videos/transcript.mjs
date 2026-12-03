// Расшифровка отрезка игры — общая для разметки речей (speeches.mjs) и очереди разбора (queue.mjs):
// субтитры YouTube; если они почти не покрывают игру — Whisper на всё окно; иначе Whisper в дырах субтитров.
import { sliceSubs } from './lib.mjs';
import { getSubs } from './subs.mjs';
import { coverage, gaps, merge, transcribe } from './whisper.mjs';

export const MIN_HOLES = 30; // секунд дыр в речи, начиная с которых дорасшифровываем Whisper'ом

/** Окно игры с запасом, но без соседних игр. */
export const gameWindow = (seg) => [Math.max(seg.prevEnd, seg.a - 30), Math.min(seg.nextStart, seg.b + 90)];

export const holeSeconds = (subs, from, to) => gaps(subs, from, to).reduce((n, [a, b]) => n + b - a, 0);

/** Строки [{t, text}] игры; log — куда писать, что пришлось расшифровывать. */
export async function gameLines(seg, log = () => {}) {
  let subs = null;
  try { subs = await getSubs(seg.v); } catch { /* нет субтитров — расшифруем звук */ }
  const [from, to] = gameWindow(seg);
  if (coverage(subs, from, to) < 0.85) {
    log(`  ${seg.v} ${Math.round(from / 60)}–${Math.round(to / 60)} мин: субтитров мало, расшифровываю звук (Whisper)`);
    return transcribe(seg.v, [[from, to]]);
  }
  const holes = gaps(subs, from, to);
  const sec = holes.reduce((n, [a, b]) => n + b - a, 0);
  if (sec < MIN_HOLES) return subs;
  log(`  ${seg.v} ${Math.round(from / 60)}–${Math.round(to / 60)} мин: в субтитрах дыры ${Math.round(sec / 60)} мин — дорасшифровываю (Whisper)`);
  return merge(subs, await transcribe(seg.v, holes.map(([a, b]) => [a - 2, b + 2])));
}

export async function gameTranscript(seg, log) {
  const [from, to] = gameWindow(seg);
  return sliceSubs(await gameLines(seg, log), from, to);
}
