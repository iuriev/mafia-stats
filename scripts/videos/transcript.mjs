// Расшифровка отрезка игры — общая для разметки речей (speeches.mjs) и очереди разбора (queue.mjs):
// субтитры YouTube + Whisper в дырах субтитров (если субтитров нет совсем — дыра на всю игру).
import { sliceSubs } from './lib.mjs';
import { getSubs } from './subs.mjs';
import { gaps, merge, transcribe } from './whisper.mjs';

export const MIN_HOLES = 30; // секунд дыр в речи, начиная с которых дорасшифровываем Whisper'ом

/** Окно игры с запасом, но без соседних игр. */
export const gameWindow = (seg) => [Math.max(seg.prevEnd, seg.a - 30), Math.min(seg.nextStart, seg.b + 90)];

export const holeSeconds = (subs, from, to) => gaps(subs, from, to).reduce((n, [a, b]) => n + b - a, 0);

/** Строки [{t, text}] игры; log — куда писать, что пришлось расшифровывать. */
export async function gameLines(seg, log = () => {}) {
  let subs = null;
  try {
    subs = await getSubs(seg.v);
  } catch {
    /* нет субтитров — расшифруем звук */
  }
  const [from, to] = gameWindow(seg);
  const holes = gaps(subs, from, to);
  const sec = holes.reduce((n, [a, b]) => n + b - a, 0);
  if (sec < MIN_HOLES) return subs || [];
  // Whisper только дополняет субтитры YouTube и никогда их не заменяет: если звук в записи испорчен
  // (25.11.2026, стол 2: тишина и «Ммм»), Whisper вернёт мусор, а субтитры YouTube останутся.
  log(`  ${seg.v} ${Math.round(from / 60)}–${Math.round(to / 60)} мин: в субтитрах дыры ${Math.round(sec / 60)} мин — дорасшифровываю (Whisper)`);
  return merge(
    subs,
    await transcribe(
      seg.v,
      holes.map(([a, b]) => [a - 2, b + 2]),
    ),
  );
}

export async function gameTranscript(seg, log) {
  const [from, to] = gameWindow(seg);
  return sliceSubs(await gameLines(seg, log), from, to);
}
