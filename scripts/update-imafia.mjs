// Тянет игры клуба с imafia.org и обновляет data/imafia.json.
// Запуск: node scripts/update-imafia.mjs [--dry]
//   --dry  ничего не записывает, только печатает, что нашлось и что не сошлось.
// Игры никогда не удаляются: если страница не разобралась, данные остаются прежними.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { stringifyData } from './lib/json.mjs';

const CLUB_ID = 106;
const BASE = 'https://imafia.org';
const MAX_PAGES = 40;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = resolve(root, 'data/imafia.json');
const DRY = process.argv.includes('--dry');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(page) {
  const url = `${BASE}/club/${CLUB_ID}?page=${page}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'mafia-stats/1.0 (+https://github.com/iuriev/mafia-stats; daily club stats update)',
        Accept: 'text/html',
        'Accept-Language': 'uk,ru;q=0.8,en;q=0.5',
      },
    });
    if (res.ok) return res.text();
    console.warn(`страница ${page}: HTTP ${res.status}, попытка ${attempt}`);
    if (res.status === 403 || res.status === 503) {
      const body = await res.text();
      if (/cf-chl|challenge-platform|Just a moment/i.test(body))
        throw new Error(`imafia.org отвечает проверкой Cloudflare (HTTP ${res.status}) — автоматический доступ заблокирован`);
    }
    await sleep(2000 * attempt);
  }
  throw new Error(`не удалось загрузить страницу ${page}`);
}

const num = (s) => {
  const m = String(s).match(/-?\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(',', '.')) : null;
};

export function parseGames(html) {
  const doc = parse(html);
  const out = [];
  for (const el of doc.querySelectorAll('.games_item_js')) {
    const name = el.querySelector('.games_item_name')?.text.trim() || '';
    const no = name.match(/#\s*(\d+)/)?.[1];
    const dm = (el.querySelector('.games_item_date')?.text || '').match(/(\d{2})\.(\d{2})\.(\d{4})/);
    const resEl = el.querySelector('.games_item_result');
    const win = resEl?.classList.contains('result_1') ? 1 : resEl?.classList.contains('result_2') ? 2 : 0;
    if (!no || !dm) continue;
    const seats = [];
    const players = {};
    for (const tr of el.querySelectorAll('.games_item_tr')) {
      const td = tr.querySelectorAll('.games_item_td');
      if (td.length < 5) continue;
      const seat = num(td[0].text);
      const role = num(td[2].querySelector('.games_item_role')?.classNames.match(/role_(\d)/)?.[0] || '');
      const pts = td[3].text.trim();
      const [main, extra] = pts.split('/');
      const a = td[4].querySelector('a');
      const uid = num((a?.getAttribute('href') || '').match(/\/u\/(\d+)/)?.[1] || '');
      const bmEl = tr.querySelector('.games_item_bm');
      if (!seat || !role || !uid) continue;
      players[uid] = a.text.trim();
      seats[seat - 1] = [uid, role, num(main), num(extra) ?? 0, tr.classList.contains('highlighted') ? 1 : 0, bmEl ? num(bmEl.text) : null];
    }
    if (seats.filter(Boolean).length !== 10) {
      console.warn(`игра #${no}: разобрано мест ${seats.filter(Boolean).length} из 10 — пропускаю`);
      continue;
    }
    out.push({ game: { id: `club-${no}`, kind: 'c', no: String(no), date: `${dm[3]}-${dm[2]}-${dm[1]}`, win, seats }, players });
  }
  return out;
}

async function main() {
  const db = JSON.parse(await readFile(FILE, 'utf8'));
  const byId = new Map(db.games.map((g) => [g.id, g]));
  const parsed = [];
  for (let p = 1; p <= MAX_PAGES; p++) {
    const html = await fetchPage(p);
    const games = parseGames(html);
    console.log(`страница ${p}: ${games.length} игр`);
    if (!games.length) break;
    parsed.push(...games);
    if (games.length < 50) break;
    await sleep(1500);
  }
  if (!parsed.length) throw new Error('не нашёл ни одной игры — возможно, изменилась вёрстка сайта');

  let added = 0,
    changed = 0,
    same = 0,
    newPlayers = 0;
  for (const { game, players } of parsed) {
    for (const [uid, nick] of Object.entries(players)) {
      if (!db.players[uid]) newPlayers++;
      if (nick) db.players[uid] = nick;
    }
    const old = byId.get(game.id);
    if (!old) {
      db.games.push(game);
      byId.set(game.id, game);
      added++;
      continue;
    }
    const a = JSON.stringify([old.date, old.win, old.seats]),
      b = JSON.stringify([game.date, game.win, game.seats]);
    if (a === b) {
      same++;
      continue;
    }
    changed++;
    console.log(`изменилась игра ${game.id}:\n  было  ${a}\n  стало ${b}`);
    Object.assign(old, { date: game.date, win: game.win, seats: game.seats });
  }
  db.games.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.id.localeCompare(y.id, 'en', { numeric: true })));
  console.log(`итого: новых ${added}, изменённых ${changed}, без изменений ${same}, новых игроков ${newPlayers}`);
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
