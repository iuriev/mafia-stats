// Разметка речей по сохранённым расшифровкам (data/transcripts/) → data/marks.json:
// { gameId: { v, a, w?, sp: [[i, nom, red, black, def, claim, checks]] } }
//   sp — по речи из data/speeches.json (i — её номер): кого выставил, назвал красным / чёрным, защищал; вскрылся ли
//        (claim: 's' шериф, 'd' дон, 0 — нет) и объявленные проверки [[слот, 'r'|'b']].
// Кто за кого голосовал — не размечается: ведущий считает руки без номеров, по звуку это не восстановить (проба 07.12.2026).
// YouTube и Whisper не нужны. Локально по подписке (`claude -p`):
//   node scripts/videos/marks.mjs [--game ID ...] [--limit N] [--jobs 2] [--force] [--model sonnet|opus]
// Готовые игры (та же версия речей) пропускаются.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { loadRoles, parseObject } from './analysis.mjs';
import { bestSegments, fmtTime, readJSON, ROOT, speechesFor, writeJSON } from './lib.mjs';
import { askCli, LIMIT_RE } from './speeches.mjs';

const OUT = join(ROOT, 'data', 'marks.json');
const PROMPT = readFileSync(join(ROOT, 'scripts/videos/marks-prompt.md'), 'utf8');
const ROLE = { 1: 'мирный', 2: 'шериф', 3: 'мафия', 4: 'дон' };

/** Расшифровка из data/transcripts/<id>.txt.gz без первой строки-заголовка; нет файла — null. */
export function savedTranscript(gid) {
  try {
    return gunzipSync(readFileSync(join(ROOT, 'data/transcripts', `${gid}.txt.gz`)))
      .toString('utf8')
      .replace(/^#[^\n]*\n/, '');
  } catch {
    return null;
  }
}

export function buildMarksPrompt(g, speeches, transcript) {
  const seats = g.seats.map(([r], i) => `${i + 1} — ${ROLE[r] || '?'}`).join('\n');
  const result = g.win === 1 ? 'победа города (красных)' : g.win === 2 ? 'победа мафии (чёрных)' : 'ничья';
  const sp = speeches.map(([s, a, b, k, t, alive], i) => `${i}. слот ${s}: ${fmtTime(a)}–${fmtTime(b)} ${k}, живых ${alive ?? '?'} — ${t}`).join('\n');
  return PROMPT.replace('{{SEATS}}', seats).replace('{{RESULT}}', result).replace('{{SPEECHES}}', sp).replace('{{TRANSCRIPT}}', transcript);
}

const slot = (x) => (Number.isInteger(Number(x)) && Number(x) >= 1 && Number(x) <= 10 ? Number(x) : null);
/** Слоты без повторов, без чужого мусора и без own. */
const slots = (xs, own) => [...new Set((Array.isArray(xs) ? xs : []).map(slot).filter((s) => s !== null && s !== own))];

/** Проверка ответа: всё лишнее отбрасывается; речей должно быть размечено не меньше половины. */
export function validateMarks(raw, speeches) {
  if (!raw || typeof raw !== 'object') throw new Error('ответ не объект');
  const seen = new Set();
  const sp = [];
  for (const x of Array.isArray(raw.speeches) ? raw.speeches : []) {
    const i = Number(x?.i);
    if (!Number.isInteger(i) || i < 0 || i >= speeches.length || seen.has(i)) continue;
    seen.add(i);
    const own = speeches[i][0];
    const claim = x.claim === 'sheriff' ? 's' : x.claim === 'don' ? 'd' : 0;
    const checks = (Array.isArray(x.checks) ? x.checks : [])
      .map((c) => [slot(c?.[0]), c?.[1] === 'r' || c?.[1] === 'b' ? c[1] : null])
      .filter(([s, c]) => s !== null && s !== own && c);
    sp.push([i, slots(x.nom, own), slots(x.red, own), slots(x.black, own), slots(x.def, own), claim, checks]);
  }
  sp.sort((p, q) => p[0] - q[0]);
  if (sp.length < speeches.length / 2) throw new Error(`размечено речей ${sp.length} из ${speeches.length}`);
  return { sp };
}

export async function markGame(g, speeches, transcript, model) {
  const prompt = buildMarksPrompt(g, speeches, transcript);
  let lastErr;
  for (let k = 0; k < 2; k++) {
    try {
      return validateMarks(parseObject(await askCli(prompt, model)), speeches);
    } catch (e) {
      lastErr = e;
      if (LIMIT_RE.test(e.message)) throw Object.assign(e, { limit: true });
      await new Promise((r) => setTimeout(r, 30000));
    }
  }
  throw lastErr;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : null;
  };
  const games = args.flatMap((x, i) => (args[i - 1] === '--game' ? [x] : []));
  const model = opt('--model') || 'sonnet';
  const limit = Number(opt('--limit')) || Infinity;
  const videos = readJSON(join(ROOT, 'data', 'videos.json'), { videos: {} }).videos;
  const spAll = readJSON(join(ROOT, 'data', 'speeches.json'), {});
  const db = readJSON(OUT, {});
  const roles = loadRoles();
  const todo = [];
  for (const [gid, seg] of bestSegments(videos)) {
    if (games.length && !games.includes(gid)) continue;
    const s = speechesFor(spAll[gid], seg);
    const w = spAll[gid]?.w || 0;
    if (!s?.length || !roles.has(gid)) continue;
    if (!args.includes('--force') && db[gid]?.v === seg.v && db[gid]?.a === seg.a && (db[gid].w || 0) === w) continue;
    const tr = savedTranscript(gid);
    if (!tr) continue;
    if (todo.length < limit) todo.push([gid, seg, s, w, tr]);
  }
  console.log(`К разметке: ${todo.length} игр (модель ${model})`);
  let k = 0,
    fails = 0,
    stop = '';
  const worker = async () => {
    for (let job; !stop && (job = todo.shift()); ) {
      const [gid, seg, s, w, tr] = job;
      const t0 = Date.now();
      try {
        const m = await markGame(roles.get(gid), s, tr, model);
        db[gid] = { v: seg.v, a: seg.a, ...(w ? { w } : {}), ...m };
        writeJSON(OUT, db);
        console.log(`[${++k}] ${gid} → речей ${m.sp.length}/${s.length} [${Math.round((Date.now() - t0) / 1000)} с]`);
      } catch (e) {
        fails++;
        if (e.limit) stop = 'лимит: ' + e.message.split('\n')[0].slice(0, 200);
        console.log(`  ${gid} ошибка: ${e.message.split('\n')[0]}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Number(opt('--jobs')) || 2 }, worker));
  console.log(`Готово: ${k}, ошибок: ${fails}, всего размечено: ${Object.keys(db).length}`);
  if (stop) {
    console.log(`ПАУЗА: ${stop}`);
    process.exit(3);
  }
  if (fails && !k) process.exit(1);
}
