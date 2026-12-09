// Тянет игры с emotion.games и обновляет data/emotion.json.
// Запуск: node scripts/update-emotion.mjs [--dry] [--full]
//   --dry   ничего не записывает, только печатает, что нашлось;
//   --full  перекачивает все вечера и турниры, а не только новые и недавние.
//
// Что берём: все вечера клубов CLUBS и игры турниров, где сидел хотя бы один член этих клубов
// (турниры — из профилей членов клубов). У emotion открытый JSON API (api-v1.emotion.games), без входа.
// Игрок — по profile_id (ники меняются и повторяются). В файл пишутся только id, ник и протокол игры:
// имена, комментарии судей и аватары не сохраняются (data.json публичный).
// Игры никогда не удаляются: если что-то не скачалось, данные остаются прежними.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringifyData } from './lib/json.mjs';

export const CLUBS = [8, 50];
const API = 'https://api-v1.emotion.games';
/** Вечера и турниры моложе стольких дней перекачиваются каждый раз: протокол могут поправить. */
const FRESH_DAYS = 21;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = resolve(root, 'data/emotion.json');
const DRY = process.argv.includes('--dry');
const FULL = process.argv.includes('--full');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(API + path, {
      headers: { 'User-Agent': 'mafia-stats/1.0 (+https://github.com/iuriev/mafia-stats; daily stats update)', Accept: 'application/json' },
    }).catch((e) => ({ ok: false, status: e.message }));
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`${path}: ответ не JSON (${ct}) — возможно, изменился API`);
      return res.json();
    }
    console.warn(`${path}: HTTP ${res.status}, попытка ${attempt}`);
    await sleep(2000 * attempt);
  }
  throw new Error(`не удалось загрузить ${path}`);
}

/** Роль emotion → наша: 1 мирный, 2 шериф, 3 мафия, 4 дон. */
const ROLE = { red: 1, sheriff: 2, black: 3, don: 4 };
/** Итог: red — город, black — мафия; остальное (ничья) — 0. */
const WIN = { red: 1, black: 2 };
const team = (r) => (r <= 2 ? 1 : 2);
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * Протокол игры → место [profile_id, роль, баллы, доп, убит первым, лучший ход].
 * Баллы — null (как у fiim: шкала imafia «2 за победу / 1 за поражение» здесь не применяется).
 * Доп — всё, что сверх балла за победу: плюсы − штрафы + «core five» (компенсация убитому первым), как доп у
 * imafia и fiim, где лучший ход тоже входит в доп. Берём значения без турнирного коэффициента k (поля *_base).
 * Лучший ход (сколько чёрных из трёх) emotion не отдаёт — null.
 */
export function seatOf(row, win) {
  const r = ROLE[row.role];
  if (!r || !(row.profile_id > 0)) return null;
  const won = win !== 0 && team(r) === win ? 1 : 0;
  let ex;
  if ('plus_points' in row) {
    const plus = row.plus_points_base ?? row.plus_points ?? 0;
    const minus = row.minus_points_base ?? row.minus_points ?? 0;
    const c5 = row.core_five_hint_base ?? row.core_five_hint ?? 0;
    ex = plus - minus + c5;
  } else {
    ex = (row.points ?? 0) - won;
  }
  return [row.profile_id, r, null, r2(ex), row.killed_first ? 1 : 0, null];
}

/** Игра из протокола; null — неполная (не 10 мест, нет итога). */
export function gameOf({ id, kind, date, result, rows, src }) {
  const win = WIN[result] ?? (result === 'draw' || result === 'tie' ? 0 : null);
  if (win == null || !Array.isArray(rows) || rows.length !== 10) return null;
  const seats = [];
  for (const row of rows) {
    const s = seatOf(row, win);
    if (!s || !(row.place >= 1 && row.place <= 10) || seats[row.place - 1]) return null;
    seats[row.place - 1] = s;
  }
  if (seats.filter(Boolean).length !== 10 || new Set(seats.map((s) => s[0])).size !== 10) return null;
  return { id: 'e' + id, kind, no: String(id), date, win, seats, src };
}

const day = (iso) => String(iso).slice(0, 10);
const nickOf = (players, row) => {
  if (row.profile_id > 0 && row.nickname) players[row.profile_id] = String(row.nickname).trim();
};

/** Игры вечера клуба (/club/events/<id>). */
export function eventGames(ev) {
  const out = [];
  const players = {};
  const date = day(ev.event.start_date);
  for (const t of ev.tables || [])
    for (const s of t.sessions || []) {
      for (const r of s.rows || []) nickOf(players, r);
      const g = gameOf({ id: s.game_id, kind: 'c', date, result: s.result, rows: s.rows, src: 'c' + ev.event.id });
      if (g) out.push(g);
    }
  return { games: out, players };
}

/** Игры турнира (/tournament/tournaments/seating_games_tab/<id>): только столы, где есть кто-то из keep. */
export function tournamentGames(tab, date, keep) {
  const out = [];
  const players = {};
  for (const part of ['qualifiers', 'finals'])
    for (const line of tab[part]?.lines || [])
      for (const t of line.tables || []) {
        const gb = t.game_board;
        if (!gb || !t.finished) continue;
        const rows = gb.rows || [];
        if (!rows.some((r) => keep.has(r.profile_id))) continue;
        for (const r of rows) nickOf(players, r);
        const g = gameOf({ id: gb.game_id, kind: 't', date, result: t.game_result, rows, src: 't' + tab.tournament_id });
        if (g) out.push(g);
      }
  return { games: out, players };
}

const ageDays = (d) => (Date.now() - Date.parse(d + 'T00:00:00Z')) / 864e5;

async function main() {
  let db;
  try {
    db = JSON.parse(await readFile(FILE, 'utf8'));
  } catch {
    db = { players: {}, members: [], seen: {}, games: [], updated: '' };
  }
  db.seen ||= {};
  const byId = new Map(db.games.map((g) => [g.id, g]));
  const found = [];
  const players = {};
  const merge = (r) => {
    found.push(...r.games);
    Object.assign(players, r.players);
  };
  const want = (key, date) => FULL || !db.seen[key] || ageDays(date) <= FRESH_DAYS;

  // Члены клубов (по страницам).
  const members = new Set();
  for (const c of CLUBS) {
    for (let p = 1; p <= 50; p++) {
      const d = await api(`/club/clubs/${c}?page=${p}`);
      for (const m of d.members || []) {
        members.add(m.profile_id);
        if (m.nickname) players[m.profile_id] = String(m.nickname).trim();
      }
      if (p >= (d.members_pagination?.total_pages || 1)) break;
      await sleep(250);
    }
  }
  console.log(`членов клубов ${CLUBS.join(', ')}: ${members.size}`);

  // Вечера клубов.
  let evN = 0;
  for (const c of CLUBS) {
    const list = (await api(`/club/clubs/${c}/events`)).events || [];
    for (const e of list) {
      const date = day(e.start_date);
      if (!e.games_count || !want('c' + e.id, date)) continue;
      merge(eventGames(await api(`/club/events/${e.id}`)));
      db.seen['c' + e.id] = date;
      evN++;
      await sleep(250);
    }
  }
  console.log(`вечеров скачано: ${evN}`);

  // Турниры членов клубов (по профилям).
  const tours = new Map();
  for (const pid of members) {
    const p = await api(`/year_points/player/${pid}`);
    for (const t of p.tournaments || []) tours.set(t.id, day(t.start_date));
    await sleep(250);
  }
  let tN = 0;
  for (const [id, date] of [...tours].sort((a, b) => (a[1] < b[1] ? -1 : 1))) {
    if (!want('t' + id, date)) continue;
    merge(tournamentGames(await api(`/tournament/tournaments/seating_games_tab/${id}`), date, members));
    db.seen['t' + id] = date;
    tN++;
    await sleep(250);
  }
  console.log(`турниров: ${tours.size}, скачано: ${tN}`);

  let added = 0,
    changed = 0,
    same = 0,
    newPlayers = 0;
  for (const [pid, nick] of Object.entries(players)) {
    if (!db.players[pid]) newPlayers++;
    db.players[pid] = nick;
  }
  const seen = new Set();
  for (const g of found) {
    if (seen.has(g.id)) continue; // одна игра в двух турнирах-копиях
    seen.add(g.id);
    const old = byId.get(g.id);
    if (!old) {
      db.games.push(g);
      byId.set(g.id, g);
      added++;
      continue;
    }
    const a = JSON.stringify([old.date, old.win, old.seats]),
      b = JSON.stringify([g.date, g.win, g.seats]);
    if (a === b) {
      same++;
      continue;
    }
    changed++;
    console.log(`изменилась игра ${g.id}:\n  было  ${a}\n  стало ${b}`);
    Object.assign(old, { date: g.date, win: g.win, seats: g.seats });
  }
  db.members = [...new Set([...(db.members || []), ...members])].sort((a, b) => a - b);
  db.games.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : +x.no - +y.no));
  console.log(`итого: новых ${added}, изменённых ${changed}, без изменений ${same}, новых игроков ${newPlayers}; всего игр ${db.games.length}`);
  if (DRY) return;
  if (added || changed || newPlayers) db.updated = new Date().toISOString().slice(0, 10);
  await writeFile(FILE, stringifyData(db));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error('ОШИБКА:', e.message);
    process.exit(1);
  });
}
