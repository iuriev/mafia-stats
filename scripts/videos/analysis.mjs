// Разбор игры по расшифровке и настоящим ролям → data/analysis.json:
// { gameId: {v: videoId, a: начало игры, sum, key: [t, текст] | null, tl: [[t, этап, текст]], pl: [[slot, оценка -1|0|1, текст]]} }.
// Нужны уже размеченные речи (speeches.mjs). Готовые игры пропускаются.
// Расшифровка — из очереди data/analysis-queue/ (см. queue.mjs) или из субтитров в .cache; после разбора файл очереди удаляется.
// Локально: node scripts/videos/analysis.mjs [--game ID] [--limit N] [--jobs 2] [--force] [--model sonnet|opus] — подписка, `claude -p`.
// GitHub Actions: --api (ANTHROPIC_API_KEY) — разбирает только игры из очереди, субтитры не качает.
// --queue — ничего не разбирать, только положить в очередь неразобранные игры (чтобы их разобрал GitHub).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { ROOT, readJSON, writeJSON, bestSegments, speechesFor, fmtTime, parseTime, sliceSubs } from './lib.mjs';
import { transcriptFor, queued, queueGame, dropQueued } from './queue.mjs';
import { gameWindow } from './transcript.mjs';
import { getSubs } from './subs.mjs';
import { askCli, askApi, LIMIT_RE } from './speeches.mjs';

const OUT = join(ROOT, 'data', 'analysis.json');
const TR = join(ROOT, 'data', 'transcripts');

/** Расшифровка игры навсегда в репозитории: data/transcripts/<id>.txt.gz, первая строка — откуда она. */
export function saveTranscript(gid, seg, w, text) {
  mkdirSync(TR, { recursive: true });
  const head = `# ${gid} · видео ${seg.v} · ${fmtTime(seg.a)}–${fmtTime(seg.b)} · ${w ? 'субтитры YouTube + Whisper' : 'субтитры YouTube'}\n`;
  writeFileSync(join(TR, `${gid}.txt.gz`), gzipSync(head + text + '\n', { level: 9 }));
}
const PROMPT = readFileSync(join(ROOT, 'scripts/videos/analysis-prompt.md'), 'utf8');
const ROLE = { 1: 'мирный', 2: 'шериф', 3: 'мафия', 4: 'дон' };

/** Игры с ролями: id → {nicks, seats: [[роль, доп, убит первым]], win}. */
export function loadRoles() {
  const f = readJSON(join(ROOT, 'data', 'fiim.json'));
  const im = readJSON(join(ROOT, 'data', 'imafia.json'));
  const nick = (v) => (v < 0 ? f.nicks[-v - 1] : im.players[v]) ?? '?';
  const m = new Map();
  for (const g of [...f.games, ...im.games]) {
    m.set(g.id, { win: g.win, nicks: g.seats.map((s) => nick(s[0])), seats: g.seats.map((s) => [s[1], s[3] || 0, s[4] ? 1 : 0]) });
  }
  return m;
}

export function buildPrompt(g, speeches, transcript) {
  const seats = g.seats
    .map(([r, ex, fk], i) => `${i + 1} — ${g.nicks[i]} — ${ROLE[r] || '?'} — ${ex > 0 ? '+' : ''}${ex}${fk ? ' — убит первым' : ''}`)
    .join('\n');
  const result = g.win === 1 ? 'победа города (красных)' : g.win === 2 ? 'победа мафии (чёрных)' : 'ничья';
  const sp = speeches.map(([s, a, b, k, t]) => `${s}: ${fmtTime(a)}–${fmtTime(b)} ${k} — ${t}`).join('\n');
  return PROMPT.replace('{{SEATS}}', seats).replace('{{RESULT}}', result).replace('{{SPEECHES}}', sp).replace('{{TRANSCRIPT}}', transcript);
}

/** Расшифровка в основном из мусора Whisper («Thank you.», «Продолжение следует.») или повторов — разбирать нельзя. */
export function isJunk(transcript) {
  const lines = transcript
    .split('\n')
    .map((l) => l.replace(/^\[[\d:]+\]\s*/, '').trim())
    .filter(Boolean);
  if (lines.length < 20) return true;
  const junk = lines.filter((l) => /^(thank you\.?|thanks for watching!?|продолжение следует\.?|дякую за перегляд!?|субтитр.*)$/i.test(l)).length;
  return junk / lines.length > 0.3 || new Set(lines).size / lines.length < 0.4;
}

export function parseObject(text) {
  const a = text.indexOf('{'),
    b = text.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('в ответе нет JSON-объекта');
  return JSON.parse(text.slice(a, b + 1));
}

const str = (x) => String(x ?? '').trim();
/** Таймкод в секунды; вне игры (с запасом) — null. */
const sec = (t, a, b) => {
  const s = typeof t === 'number' ? t : parseTime(t);
  return Number.isFinite(s) && s >= a - 60 && s <= b + 120 ? Math.round(s) : null;
};

/** Проверка ответа модели: всё лишнее отбрасывается, без сводки и игроков разбор не принимается. */
export function validateAnalysis(raw, a, b) {
  if (!raw || typeof raw !== 'object') throw new Error('ответ не объект');
  const sum = str(raw.summary);
  const tl = (Array.isArray(raw.timeline) ? raw.timeline : []).filter((x) => x && str(x.text)).map((x) => [sec(x.t, a, b), str(x.stage), str(x.text)]);
  const seen = new Set();
  const pl = (Array.isArray(raw.players) ? raw.players : [])
    .map((x) => [Number(x?.slot), [-1, 0, 1].includes(Number(x?.grade)) ? Number(x.grade) : 0, str(x?.text)])
    .filter(([s, , t]) => Number.isInteger(s) && s >= 1 && s <= 10 && t && !seen.has(s) && seen.add(s))
    .sort((p, q) => p[0] - q[0]);
  if (!sum || pl.length < 8) throw new Error(`неполный разбор: сводка ${sum ? 'есть' : 'нет'}, игроков ${pl.length}`);
  const key = raw.key && str(raw.key.text) ? [sec(raw.key.t, a, b), str(raw.key.text)] : null;
  return { sum, key, tl, pl };
}

export async function analyseGame(gid, seg, g, speeches, { model, api }, onTranscript = () => {}) {
  let transcript = queued(gid, seg) ?? '';
  if (!api && transcript.length < 500) transcript = await transcriptFor(seg); // в очереди мог остаться неполный вариант
  if (transcript.length < 500) throw new Error('пустая расшифровка');
  if (isJunk(transcript)) throw Object.assign(new Error('расшифровка — мусор Whisper, разбор не трогаю'), { skip: true });
  onTranscript(transcript);
  const prompt = buildPrompt(g, speeches, transcript);
  let lastErr;
  for (let k = 0; k < 2; k++) {
    try {
      const text = api ? await askApi(prompt, process.env.ANALYSIS_MODEL || 'claude-sonnet-5-5') : await askCli(prompt, model);
      return validateAnalysis(parseObject(text), seg.a, seg.b);
    } catch (e) {
      lastErr = e;
      if (LIMIT_RE.test(e.message)) throw Object.assign(e, { limit: true });
      if (e.final) throw e;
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
  const api = args.includes('--api');
  if (api && !process.env.ANTHROPIC_API_KEY) throw new Error('--api требует ANTHROPIC_API_KEY');
  const model = opt('--model') || 'sonnet';
  const toQueue = args.includes('--queue');
  if (args.includes('--save-transcripts')) {
    await saveAll();
    process.exit(0);
  }
  const limit = Number(opt('--limit')) || Infinity;
  const videos = readJSON(join(ROOT, 'data', 'videos.json'), { videos: {} }).videos;
  const sp = readJSON(join(ROOT, 'data', 'speeches.json'), {});
  const db = readJSON(OUT, {});
  const roles = loadRoles();
  const todo = [];
  for (const [gid, seg] of bestSegments(videos)) {
    if (opt('--game') && gid !== opt('--game')) continue;
    const s = speechesFor(sp[gid], seg);
    const w = sp[gid]?.w || 0; // версия расшифровки речей: переразметили с Whisper — разбираем заново
    if (!s || !s.length || !roles.has(gid)) continue; // нет речей (в том числе неудачная переразметка) — прежний разбор не трогаем
    if (!args.includes('--force') && db[gid]?.v === seg.v && db[gid]?.a === seg.a && (db[gid].w || 0) === w) {
      dropQueued(gid);
      continue;
    }
    if (api && !queued(gid, seg)) continue; // на GitHub субтитров нет — только очередь
    if (todo.length < limit) todo.push([gid, seg, s, w]);
  }
  console.log(toQueue ? `В очередь: ${todo.length} игр` : `К разбору: ${todo.length} игр (модель ${api ? 'API' : model})`);
  let k = 0,
    fails = 0,
    stop = '';
  const worker = async () => {
    for (let job; !stop && (job = todo.shift()); ) {
      const [gid, seg, s, w] = job;
      const t0 = Date.now();
      try {
        if (toQueue) {
          await queueGame(gid, seg);
          console.log(`[${++k}] ${gid} → в очередь`);
          continue;
        }
        let text = '';
        db[gid] = { v: seg.v, a: seg.a, ...(w ? { w } : {}), ...(await analyseGame(gid, seg, roles.get(gid), s, { model, api }, (t) => (text = t))) };
        saveTranscript(gid, seg, w, text);
        writeJSON(OUT, db);
        dropQueued(gid);
        console.log(`[${++k}] ${gid} → ${db[gid].tl.length} событий, ${db[gid].pl.length} игроков [${Math.round((Date.now() - t0) / 1000)} с]`);
      } catch (e) {
        if (e.skip) {
          console.log(`  ${gid} пропуск: ${e.message}`);
          continue;
        }
        fails++;
        if (e.limit) stop = 'лимит: ' + e.message.split('\n')[0].slice(0, 200);
        console.log(`  ${gid} ошибка: ${e.message.split('\n')[0]}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Number(opt('--jobs')) || 2 }, worker));
  console.log(`Готово: ${k}, ошибок: ${fails}, всего разобрано: ${Object.keys(db).length}`);
  if (stop) {
    console.log(`ПАУЗА: ${stop}`);
    process.exit(3);
  }
  if (fails && !k) process.exit(1); // ни одной игры не разобрали — пусть workflow покажет ошибку
}

/** Расшифровки уже разобранных игр → data/transcripts/ только из кэша ноутбука (YouTube и Whisper не трогаем). */
async function saveAll() {
  process.env.VIDEOS_CACHE_ONLY = '1';
  const videos = readJSON(join(ROOT, 'data', 'videos.json'), { videos: {} }).videos;
  const sp = readJSON(join(ROOT, 'data', 'speeches.json'), {});
  let ok = 0,
    skip = 0;
  for (const [gid, seg] of bestSegments(videos)) {
    if (!speechesFor(sp[gid], seg)) continue;
    if (existsSync(join(TR, `${gid}.txt.gz`))) {
      skip++;
      continue;
    }
    const w = sp[gid]?.w || 0;
    let text = queued(gid, seg) || '';
    if (text.length < 500) text = await transcriptFor(seg).catch(() => '');
    if (text.length < 500 && !w) {
      // речи размечены по одним субтитрам — их и сохраняем
      const subs = await getSubs(seg.v).catch(() => null);
      const [from, to] = gameWindow(seg);
      if (subs) text = sliceSubs(subs, from, to);
    }
    if (text.length < 500 || isJunk(text)) {
      console.log(`  ${gid}: расшифровки нет в кэше`);
      continue;
    }
    saveTranscript(gid, seg, w, text);
    ok++;
  }
  console.log(`Сохранено расшифровок: ${ok}, уже были: ${skip}`);
}
