// Рекорды и ачивки: серии с датами, идеальные вечера, недели подряд, ничьи в клубе, уровни ачивок.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, FIXTURE } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { Game, PlayerKey, Role, Seat } from '../types';
import { achievements, allStats, clubRecords, weekOf } from './records';

let seq = 0;
/** Игра: seats — [ключ, роль, доп?, убит первым?, лучший ход?]; win 1 — город, 2 — мафия. */
const G = (date: string, win: 1 | 2, seats: [PlayerKey, Role, number?, number?, (number | null)?][], no = String(++seq)): Game => ({
  id: 'g' + seq + date,
  src: 'i',
  kind: 'c',
  no,
  date,
  win,
  seats: seats.map(([k, r, ex = 0, fk = 0, bm = null]): Seat => ({ k, r, pts: null, ex, fk, bm: bm as number | null })),
});
const day = (d: number) => `2026-01-${String(d).padStart(2, '0')}`;

describe('allStats / clubRecords', () => {
  it('серия побед, шерифом и доном; номер «10» после «9»', () => {
    const A = [
      G(
        day(1),
        1,
        [
          [1, 2],
          [2, 4],
        ],
        '10',
      ), // 1 шериф победил (вторая по порядку)
      G(
        day(1),
        1,
        [
          [1, 1],
          [2, 3],
        ],
        '9',
      ), // первая по порядку: 1 мирный победил
      G(day(2), 2, [
        [1, 2],
        [2, 4],
      ]), // 1 шериф проиграл; 2 дон победил
      G(day(2), 2, [
        [1, 3],
        [2, 4],
      ]), // 1 мафия победил; 2 дон победил
    ];
    const s = allStats(A);
    expect(s.get(1)!.recs.winStreak!.v).toBe(2);
    expect(s.get(1)!.recs.winStreak!.id).toBe(A[0]!.id); // серия закончилась на «10»
    expect(s.get(1)!.recs.winStreak!.from!.id).toBe(A[1]!.id); // и началась на «9»
    expect(s.get(2)!.recs.donStreak!.from!.date).toBe(day(2));
    expect(s.get(1)!.recs.sherStreak!.v).toBe(1);
    expect(s.get(2)!.recs.donStreak!.v).toBe(2);
    expect(s.get(2)!.donW).toBe(2);
    expect(s.get(1)!.sherW).toBe(1);
  });

  it('идеальный вечер — только от 4 игр', () => {
    const A = [
      ...[1, 2, 3, 4].map((i) => G(day(5), 1, [[7, 1, 0.5, i === 1 ? 1 : 0, i === 2 ? 3 : null]])),
      ...[1, 2, 3].map(() => G(day(6), 1, [[8, 1, 1.2]])),
    ];
    const s = allStats(A);
    expect(s.get(7)!.recs.perfect!.v).toBe(1); // сколько идеальных вечеров
    expect(s.get(7)!.first.perfect!.date).toBe(day(5));
    expect(s.get(8)!.recs.perfect).toBeNull(); // 3 игры — не идеальный вечер
  });

  it('weekOf: понедельник недели', () => {
    expect(weekOf('2026-12-02')).toBe('2026-11-30'); // среда
    expect(weekOf('2026-12-06')).toBe('2026-11-30'); // воскресенье
    expect(weekOf('2026-11-30')).toBe('2026-11-30');
  });

  it('недели подряд: хватает одной игры в неделю; пропущенная неделя обрывает; неделя без игр клуба — нет', () => {
    // клуб: среда+пятница каждую неделю; игрок 1 — только по средам → серия не рвётся из-за пятниц
    const A = [
      G('2026-01-07', 1, [
        [1, 1],
        [2, 1],
      ]),
      G('2026-01-09', 1, [[2, 1]]), // неделя 1
      G('2026-01-14', 1, [[1, 1]]),
      G('2026-01-16', 1, [[2, 1]]), // неделя 2
      // неделя 3 (19–25.01) клуб не играл
      G('2026-01-28', 1, [[1, 1]]), // неделя 4: игрок 2 пропустил
      G('2026-02-04', 1, [
        [1, 1],
        [2, 1],
      ]), // неделя 5
    ];
    const s = allStats(A);
    expect(s.get(1)!.recs.weekStreak!.v).toBe(4);
    expect(s.get(1)!.recs.weekStreak!.from!.date).toBe('2026-01-07');
    expect(s.get(1)!.recs.weekStreak!.date).toBe('2026-02-04');
    expect(s.get(2)!.recs.weekStreak!.v).toBe(2);
  });

  it('ничья в клубе — держатель тот, кто достиг раньше', () => {
    const A = [G(day(1), 1, [[5, 1]]), G(day(1), 1, [[5, 1]]), G(day(3), 1, [[6, 1]]), G(day(3), 1, [[6, 1]])];
    const r = clubRecords(A).find((x) => x.k === 'winStreak')!;
    expect(r).toMatchObject({ v: 2, who: 5 });
  });

  it('ачивки: уровни и следующий порог', () => {
    const A = Array.from({ length: 12 }, (_, i) => G(day(1 + (i % 28)), 1, [[9, 2]]));
    const a = achievements(allStats(A).get(9)!);
    const sher = a.find((x) => x.k === 'sherW')!;
    expect(sher).toMatchObject({ v: 12, got: 1, next: 25 });
    const games = a.find((x) => x.k === 'games')!;
    expect(games).toMatchObject({ v: 12, got: 0, next: 100 });
    expect(a.find((x) => x.k === 'perfect')).toMatchObject({ got: 0, when: null });
    expect(a).toHaveLength(5);
    expect(a.find((x) => x.k === 'winStreak')).toMatchObject({ v: 12, got: 3, next: null });
  });

  it.skipIf(!existsSync(FIXTURE))('фикстура: у 5686 игр столько же, сколько в его выборке; рекорды клуба не хуже его', () => {
    const D = fixture();
    const { A, M } = selectGames(D, makeKey(ctxOf(D)), { src: 'all', per: 'all' }, 5686);
    const me = allStats(A).get(5686)!;
    expect(me.n).toBe(M.length);
    expect(me.recs.winStreak!.v).toBeGreaterThan(0);
    for (const r of clubRecords(A)) {
      const mine = me.recs[r.k];
      if (mine) expect(r.v).toBeGreaterThanOrEqual(mine.v);
    }
  });
});

describe('идеальные вечера: количество и последний', () => {
  it('v — сколько было, дата — последнего', () => {
    const A = [1, 2].flatMap((d) => [1, 2, 3, 4].map(() => G(day(d * 7), 1, [[3, 1]])));
    const r = allStats(A).get(3)!.recs.perfect!;
    expect(r).toMatchObject({ v: 2, date: day(14) });
    expect(allStats(A).get(3)!.first.perfect!.date).toBe(day(7));
  });
});
