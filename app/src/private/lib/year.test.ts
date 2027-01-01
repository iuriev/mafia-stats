// «Как прошёл год»: счёт по месяцам и вечерам, юбилейные игры, серии, роли год к году, люди, видео.
import { describe, expect, it } from 'vitest';
import { E0, type NickCtx, type RawData, type RawGame, type RawSeat, type Role, type Win } from '../../lib/types';
import { defaultYear, yearAir, yearsOf, yearStats } from './year';

const ME = 1;
let id = 0;
/** Игра: я на слоте 1, остальные — по списку. */
const g = (date: string, win: Win, role: Role = 1, others: number[] = [2, 3]): RawGame => {
  const seat = (p: number, r: Role): RawSeat => [p, r, null, 0, 0, null];
  id++;
  return ['g' + id, 'i', 'c', String(id), date, win, [seat(ME, role), ...others.map((p) => seat(p, 1))], 0];
};
const ctx = (G: RawGame[]): NickCtx => ({
  D: { PL: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }, FN: [], FM: {}, FS: {}, EP: { 7: 'guest' }, EM: {}, G, ME, updated: '2026-12-31' } as RawData,
  OV: {},
  v: 1,
});
const many = (n: number, date: string, win: Win = 1, role: Role = 1) => Array.from({ length: n }, () => g(date, win, role));

describe('выбор года', () => {
  it('по умолчанию — последний завершённый, иначе последний с играми', () => {
    expect(defaultYear(['2025', '2026'], '2027-01-01')).toBe('2026');
    expect(defaultYear(['2025', '2026', '2027'], '2027-03-01')).toBe('2026');
    expect(defaultYear(['2027'], '2027-03-01')).toBe('2027');
    expect(defaultYear([], '2027-03-01')).toBeNull();
  });
  it('годы — только те, где игрок играл', () => {
    expect(yearsOf(ctx([g('2026-02-01', 1), g('2024-02-01', 1)]), 'all', ME)).toEqual(['2024', '2026']);
    expect(yearStats(ctx([g('2024-02-01', 1)]), 'all', ME, '2025')).toBeNull();
  });
});

describe('итоги года', () => {
  it('месяцы, вечера, ничья отдельно от поражения; месяц от 5 игр отмечается', () => {
    const c = ctx([...many(5, '2026-01-07'), g('2026-01-14', 0), ...many(5, '2026-03-04', 2), g('2026-05-01', 1)]);
    const Y = yearStats(c, 'all', ME, '2026')!;
    expect([Y.n, Y.w, Y.evenings, Y.people]).toEqual([12, 6, 4, 2]);
    expect(Y.months.map((m) => [m.m, m.n, m.w, m.evenings.length, m.mark])).toEqual([
      [0, 6, 5, 2, 'best'],
      [2, 5, 0, 1, 'worst'],
      [4, 1, 1, 1, null],
    ]);
    expect(Y.months[0]!.evenings[1]![0]!.res).toBe(0);
    expect(Y.months[1]!.evenings[0]![0]!.res).toBe(-1);
  });
  it('все месяцы одинаковые — не отмечаем ни одного', () => {
    const Y = yearStats(ctx([...many(5, '2026-01-07'), ...many(5, '2026-02-04')]), 'all', ME, '2026')!;
    expect(Y.months.every((m) => m.mark === null)).toBe(true);
  });
  it('юбилейная игра считается за всё время, а не с начала года', () => {
    const Y = yearStats(ctx([...many(98, '2025-05-07'), ...many(3, '2026-01-07')]), 'all', ME, '2026')!;
    expect(Y.months[0]!.evenings[0]!.map((c) => c.nth)).toEqual([null, 100, null]);
  });
  it('серия поражений: ничья её обрывает, есть начало и конец', () => {
    const c = ctx([g('2026-01-01', 2), g('2026-01-02', 0), g('2026-01-03', 2), g('2026-01-04', 2), g('2026-01-05', 1)]);
    expect(yearStats(c, 'all', ME, '2026')!.loseStreak).toMatchObject({ v: 2, date: '2026-01-04', from: { date: '2026-01-03' } });
    expect(yearStats(ctx([g('2026-01-01', 1)]), 'all', ME, '2026')!.loseStreak).toBeNull();
  });
  it('игровой день: от 20 игр и половины года; прошлый год — только если день другой', () => {
    const wed = many(20, '2026-01-07');
    const fri = many(20, '2025-01-10');
    const Y = yearStats(ctx([...fri, ...wed]), 'all', ME, '2026')!;
    expect(Y.day).toEqual({ d: 2, n: 20, of: 20 });
    expect(Y.prevDay).toEqual({ d: 4, n: 20, of: 20 });
    expect(yearStats(ctx([...many(20, '2025-01-08'), ...wed]), 'all', ME, '2026')!.prevDay).toBeNull();
    expect(yearStats(ctx(many(19, '2026-01-07')), 'all', ME, '2026')!.day).toBeNull();
    const spread = ['05', '06', '07'].flatMap((d) => many(7, '2026-01-' + d));
    expect(yearStats(ctx(spread), 'all', ME, '2026')!.day).toBeNull();
  });
  it('роли: прошлый год и заметность разницы', () => {
    const c = ctx([...many(20, '2025-01-08', 2, 2), ...many(20, '2026-01-07', 1, 2), g('2026-01-07', 2, 4)]);
    const Y = yearStats(c, 'all', ME, '2026')!;
    expect(Y.prev).toEqual({ n: 20, w: 0 });
    expect(Y.roles[1]).toEqual({ r: 2, n: 20, w: 20, pn: 20, pw: 0, sig: 1 });
    expect(Y.roles[3]).toEqual({ r: 4, n: 1, w: 1, pn: 0, pw: 0, sig: 0 });
  });
  it('новые лица — кого раньше не было за столом; в первый год их не считаем; гостей нет в списках', () => {
    const c = ctx([g('2025-01-01', 1, 1, [2]), g('2026-01-01', 1, 1, [2, 4, -(E0 + 7)]), g('2026-01-02', 1, 1, [2])]);
    const Y = yearStats(c, 'all', ME, '2026')!;
    expect(Y.top).toEqual({ k: 2, n: 2 });
    expect(Y.fresh).toEqual([{ k: 4, n: 1 }]);
    expect(Y.people).toBe(3);
    expect(yearStats(c, 'all', ME, '2025')!.fresh).toBeNull();
  });
});

describe('в эфире', () => {
  it('длительность записи и речи только своего слота с известным концом', () => {
    const a = g('2026-01-01', 1);
    const b = g('2026-01-02', 1);
    const c = ctx([a, b]);
    const db = { G: { [a[0]]: ['v', 100, 3700, 1, 0, '', 'h'], [b[0]]: ['v', 0, 1800, 1, 0, '', 'h'] } } as unknown as Parameters<typeof yearAir>[4];
    const sp = [
      [1, 200, 260, 'day', ''],
      [2, 260, 320, 'day', ''],
      [1, 400, '', 'last', ''],
    ];
    expect(yearAir(c, 'all', ME, '2026', db, { [a[0]]: [sp, null], [b[0]]: 'loading' })).toEqual({ n: 2, sec: 5400, talk: 60 });
    expect(yearAir(c, 'all', ME, '2026', { G: {} }, {})).toBeNull();
  });
});
