// Собирает dist/data.json из исходников в data/.
//   data/imafia.json          — игры и ники с imafia.org (обновляется скриптом update-imafia)
//   data/fiim.json            — архив fiim.world (заморожен, новых игр не будет)
//   data/emotion.json         — игры emotion.games (обновляется скриптом update-emotion)
//   data/nick-overrides.json  — ручные правки связей «ник fiim (или e:<id> emotion) → игрок imafia»
// Формат data.json совпадает с тем, что ждёт приложение (app/src/lib/types.ts, RawData).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = async (p) => JSON.parse(await readFile(resolve(root, p), 'utf8'));
const readOpt = async (p, def) => {
  try {
    return await read(p);
  } catch (e) {
    if (e.code === 'ENOENT') return def;
    throw e;
  }
};

/** Место игрока emotion в data.json: -(E0 + profile_id) (как E0 в app/src/lib/types.ts). */
export const E0 = 1_000_000;
const low = (s) => String(s).trim().toLowerCase();

/**
 * Автоматическая связь игроков emotion с uid imafia — только для членов клубов (members): тот, кто играет у нас,
 * состоит в одном из двух клубов Винницы. Ник (без регистра) совпадает ровно с одним ником imafia или с ником fiim,
 * связанным с одним uid (правкой или точно, не «вероятно») → [uid, 'nick']. Если на один uid так попали двое игроков emotion — обоим 'likely' (проверить).
 * Остальные — без связи (гости): их связывает владелец вручную на «Ники».
 */
export function linkEmotion(em, PL, fi, ov) {
  const byNick = new Map();
  const add = (nick, uid) => {
    const k = low(nick);
    if (!byNick.has(k)) byNick.set(k, new Set());
    byNick.get(k).add(+uid);
  };
  for (const [uid, nick] of Object.entries(PL)) add(nick, uid);
  for (const n of fi.nicks) {
    // связь fiim «вероятно» сама требует проверки — по ней не связываем
    const u = Object.hasOwn(ov, n) ? ov[n] : fi.map[n]?.[1] === 'likely' ? null : fi.map[n]?.[0];
    if (u != null) add(n, u);
  }
  const members = new Set(em.members || []);
  const EM = {};
  const perUid = new Map();
  for (const [pid, nick] of Object.entries(em.players)) {
    if (!members.has(+pid)) continue;
    const s = byNick.get(low(nick));
    if (!s || s.size !== 1) continue;
    const [uid] = s;
    EM[pid] = [uid, 'nick'];
    perUid.set(uid, (perUid.get(uid) || 0) + 1);
  }
  for (const v of Object.values(EM)) if (perUid.get(v[0]) > 1) v[1] = 'likely';
  return EM;
}

export async function buildData({ out = 'dist/data.json', updated } = {}) {
  const im = await read('data/imafia.json');
  const fi = await read('data/fiim.json');
  const ov = await read('data/nick-overrides.json');
  const em = await readOpt('data/emotion.json', { players: {}, members: [], games: [] });

  const imafia = im.games.map((g) => [g.id, 'i', g.kind, g.no, g.date, g.win, g.seats, 0]);
  const fiim = fi.games.map((g) => [g.id, 'f', g.kind, g.no, g.date, g.win, g.seats, 0]);

  // Игра на fiim считается дублем игры на imafia, если ≥8 мест совпадают по людям
  // и даты отличаются не больше чем на 10 дней. Дубли не учитываются в режиме «Всё».
  const person = (p) => {
    if (p > 0) return p;
    const n = fi.nicks[-p - 1];
    return (fi.map[n] && fi.map[n][0]) || 'f' + n;
  };
  const day = (s) => Date.parse(s + 'T00:00:00Z') / 864e5;
  let dups = 0;
  for (const f of fiim) {
    if (f[4] < '2026-08-01') continue;
    const fp = f[6].map((s) => person(s[0]));
    for (const i of imafia) {
      if (Math.abs(day(i[4]) - day(f[4])) > 10) continue;
      let same = 0;
      i[6].forEach((s, k) => {
        if (s[0] === fp[k]) same++;
      });
      if (same >= 8) {
        f[7] = i[0];
        dups++;
        break;
      }
    }
  }

  // emotion: места → -(E0 + profile_id); у игр emotion дублей с нашими нет (другие клубы и турниры).
  const emotion = em.games.map((g) => [g.id, 'e', g.kind, g.no, g.date, g.win, g.seats.map((s) => [-(E0 + s[0]), ...s.slice(1)]), 0]);
  const EP = {};
  const ES = {};
  for (const g of em.games)
    for (const s of g.seats) {
      const pid = String(s[0]);
      EP[pid] = em.players[pid] || '';
      const st = (ES[pid] ||= [0, g.date, g.date]);
      st[0]++;
      if (g.date < st[1]) st[1] = g.date;
      if (g.date > st[2]) st[2] = g.date;
    }
  const EM = linkEmotion(em, im.players, fi, ov);

  const G = [...imafia, ...fiim, ...emotion].sort((a, b) => (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const data = {
    PL: im.players,
    FN: fi.nicks,
    FM: fi.map,
    FS: fi.stats,
    EP,
    EM,
    ES,
    G,
    ME: 5686,
    OV: ov,
    updated: updated || im.updated || new Date().toISOString().slice(0, 10),
  };
  const file = resolve(root, out);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data));
  return { games: G.length, imafia: imafia.length, fiim: fiim.length, emotion: emotion.length, emLinked: Object.keys(EM).length, dups };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await buildData();
  console.log(
    `data.json: ${r.games} игр (imafia ${r.imafia}, fiim ${r.fiim}, emotion ${r.emotion}, дублей ${r.dups}); игроков emotion связано автоматически: ${r.emLinked}`,
  );
}
