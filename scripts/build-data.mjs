// Собирает dist/data.json из исходников в data/.
//   data/imafia.json          — игры и ники с imafia.org (обновляется скриптом update-imafia)
//   data/fiim.json            — архив fiim.world (заморожен, новых игр не будет)
//   data/nick-overrides.json  — ручные правки связей «ник fiim → игрок imafia»
// Формат data.json совпадает с тем, что ждёт приложение (app/src/lib/types.ts, RawData).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = async (p) => JSON.parse(await readFile(resolve(root, p), 'utf8'));

export async function buildData({ out = 'dist/data.json', updated } = {}) {
  const im = await read('data/imafia.json');
  const fi = await read('data/fiim.json');
  const ov = await read('data/nick-overrides.json');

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

  const G = [...imafia, ...fiim].sort((a, b) => (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const data = {
    PL: im.players,
    FN: fi.nicks,
    FM: fi.map,
    FS: fi.stats,
    G,
    ME: 5686,
    OV: ov,
    updated: updated || im.updated || new Date().toISOString().slice(0, 10),
  };
  const file = resolve(root, out);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data));
  return { games: G.length, imafia: imafia.length, fiim: fiim.length, dups };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await buildData();
  console.log(`data.json: ${r.games} игр (imafia ${r.imafia}, fiim ${r.fiim}, дублей ${r.dups})`);
}
