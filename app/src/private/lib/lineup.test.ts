// fcLineup: вечера «кто был в этих играх» и игроки, которых нет ни в одной отобранной игре.
import { describe, expect, it } from 'vitest';
import type { Game, PlayerKey, Role } from '../../lib/types';
import { fcLineup } from './forecast';

let id = 0;
/** Игра на дату: за столом ks (первый — дон, остальные мирные) + чужие до 10; победа города. */
function game(date: string, ks: PlayerKey[]): Game {
  const all = [...ks, ...Array.from({ length: 10 - ks.length }, (_, i) => 9000 + i)];
  return {
    id: String(++id),
    src: 'i',
    kind: '',
    no: '',
    date,
    win: 1,
    seats: all.map((k, i) => ({ k, r: (i === 0 ? 4 : 1) as Role, pts: null, ex: 0, fk: 0, bm: null })),
  };
}

describe('fcLineup: кто был в этих играх', () => {
  const ks: PlayerKey[] = [1, 2, 3, 4, 5, 6];
  const A = [
    ...Array.from({ length: 3 }, () => game('2026-10-01', [1, 2, 3, 4, 5])), // без 6
    game('2026-10-01', [1, 2, 3, 4, 'f:x']), // ниже порога — не отбирается
    ...Array.from({ length: 2 }, () => game('2026-11-05', [1, 2, 3, 4, 5])),
    game('2026-11-05', [2, 3, 4, 5, 1]),
    game('2026-09-10', [1, 2, 3, 4, 5]),
  ];

  it('группирует по дате и набору отсутствующих, новые сверху; 6 — ни в одной игре', () => {
    const lu = fcLineup(A, ks)!;
    expect(lu.L).toBe(5);
    expect(lu.ev).toEqual([
      { date: '2026-11-05', n: 3, out: [6] },
      { date: '2026-10-01', n: 3, out: [6] },
      { date: '2026-09-10', n: 1, out: [6] },
    ]);
    expect(lu.miss).toEqual([6]);
  });

  it('в один вечер разные составы — отдельные строки, сначала полнее', () => {
    const lu = fcLineup([...A, game('2026-11-05', [1, 2, 3, 4, 5, 6]), game('2026-11-05', [1, 2, 3, 4, 6])], ks)!;
    expect(lu.ev.filter((e) => e.date === '2026-11-05')).toEqual([
      { date: '2026-11-05', n: 1, out: [] },
      { date: '2026-11-05', n: 3, out: [6] },
      { date: '2026-11-05', n: 1, out: [5] },
    ]);
    expect(lu.miss).toEqual([]);
  });
});
