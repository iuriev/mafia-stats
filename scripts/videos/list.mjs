// Список трансляций канала → .cache/videos/channel.json: [{id, title, dur, date, table}].
// Запуск: node scripts/videos/list.mjs
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { CACHE, CHANNEL, writeJSON, parseTitleDate, parseTitleDayMonth, tableFromTitle } from './lib.mjs';

export function listChannel() {
  const out = execFileSync('yt-dlp', ['--no-update', '--flat-playlist', '--print', '%(id)s\t%(title)s\t%(duration)s', CHANNEL], {
    encoding: 'utf8',
    maxBuffer: 64 << 20,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const rows = out
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [id, title, dur] = l.split('\t');
      return { id, title, dur: Number(dur) || 0, date: parseTitleDate(title), table: tableFromTitle(title) };
    });
  // Канал идёт от новых к старым: дату без года («22.11 фанки») берём с годом соседнего ролика.
  rows.forEach((r, i) => {
    if (r.date) return;
    const md = parseTitleDayMonth(r.title);
    const near =
      rows.slice(i + 1).find((x) => x.date) ||
      rows
        .slice(0, i)
        .reverse()
        .find((x) => x.date);
    if (md && near) {
      let y = +near.date.slice(0, 4);
      if (`${y}-${md}` < near.date.slice(0, 10) && near.date.slice(5) > '10-01' && md < '03-01') y++;
      r.date = `${y}-${md}`;
    }
  });
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = listChannel();
  writeJSON(join(CACHE, 'channel.json'), rows, true);
  const noDate = rows.filter((r) => !r.date);
  console.log(`Видео: ${rows.length}, без даты: ${noDate.length}`);
  for (const r of noDate) console.log(`  ${r.id}  ${r.title}  (${Math.round(r.dur / 60)} мин)`);
}
