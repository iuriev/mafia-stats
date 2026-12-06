// Юбилеи сегодняшних игроков (fcJubilees): пороги, точные и «может сыграть», вечера, новички, дубли fiim.
import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import type { Game, PlayerKey } from '../../lib/types';
import { ctxOf, fixture, hasGolden } from '../../test/golden';
import { factSegs, fcJubilees, isBigJubilee, isJubilee, localToday, type JubileeFact } from './forecast';

/** Фраза юбилея по-русски, ники — как есть. */
const text = (f: JubileeFact, nm: (k: PlayerKey) => string) =>
  factSegs(f, i18n.getFixedT('ru'))
    .map((s) => (typeof s === 'string' ? s : nm(s.k)))
    .join('');

describe('пороги', () => {
  it('10, 20, дальше каждые 50; сотни — особо', () => {
    const r = [...Array(400).keys()].filter(isJubilee);
    expect(r).toEqual([10, 20, 50, 100, 150, 200, 250, 300, 350]);
    expect([100, 200, 300].every(isBigJubilee)).toBe(true);
    expect([10, 50, 150].some(isBigJubilee)).toBe(false);
  });

  it('localToday — местная дата YYYY-MM-DD', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

describe('логика на искусственных играх', () => {
  // игрок 1: n игр по одной за вечер (каждая — своя дата); игрок 2 — в тех же играх
  const games = (n: number, ks: PlayerKey[] = [1, 2], perDay = 1): Game[] =>
    [...Array(n).keys()].map((i) => ({
      id: 'g' + i,
      src: 'i',
      kind: '',
      no: String(i + 1),
      date: `2026-01-01T${String(Math.floor(i / perDay)).padStart(4, '0')}`,
      win: 1,
      seats: ks.map((k) => ({ k, r: 1 as const, pts: 0, ex: 0, fk: 0, bm: null })),
    }));
  const T = '2099-01-01';

  it('n+1 круглое — «первая же игра»; вечер считается отдельно', () => {
    const j = fcJubilees(games(49), [1], { G: 4, P: 8, today: T });
    expect(j.map((f) => [f.kind, f.m])).toEqual([
      ['ev', 50],
      ['g1', 50],
    ]);
  });

  it('круглое внутри n+2 … n+ожидаемо — «может сыграть», n в фразе', () => {
    const j = fcJubilees(games(47, [1], 2), [1], { G: 4, P: 8, today: T });
    expect(j).toHaveLength(1);
    expect(j[0]).toMatchObject({ kind: 'gm', m: 50, v: { n: 47 } });
    // вечеров 24 → сегодня 25-й, не юбилей
  });

  it('больше 10 человек — ожидаемо ⌈G·10/P⌉ игр', () => {
    const g = games(47, [1], 2);
    expect(fcJubilees(g, [1], { G: 4, P: 12, today: T })).toHaveLength(1); // ⌈3.33⌉ = 4 → до 51
    expect(fcJubilees(g, [1], { G: 4, P: 16, today: T })).toHaveLength(1); // ⌈2.5⌉ = 3 → до 50
    expect(fcJubilees(g, [1], { G: 4, P: 30, today: T })).toEqual([]); // ⌈1.33⌉ = 2 → до 49
  });

  it('игры сегодня и позже не в счёт (уже в базе)', () => {
    const g = games(52);
    const today = g[49]!.date; // раньше — 49 игр
    expect(fcJubilees(g, [1], { G: 1, P: 8, today }).map((f) => f.kind)).toEqual(['ev', 'g1']);
  });

  it('новичок и игрок без игр — без юбилея; повтор ключа — один раз', () => {
    expect(fcJubilees(games(49), [null, 3], { G: 4, P: 8, today: T })).toEqual([]);
    expect(fcJubilees(games(49), [1, 1, null], { G: 4, P: 8, today: T })).toHaveLength(2);
  });

  it('порядок: сотни, потом точные, потом «может»', () => {
    const g = [...games(99, [1]), ...games(47, [2], 2).map((x) => ({ ...x, id: 'h' + x.id, date: '2025-' + x.date.slice(5) }))];
    // игрок 1: 100-я игра (g1, сотня), 100-й вечер (ev, сотня); игрок 2: 50-я игра — «может»
    const j = fcJubilees(g, [2, 1], { G: 4, P: 8, today: T });
    expect(j.map((f) => [f.k, f.kind, f.m, f.big])).toEqual([
      [1, 'ev', 100, true],
      [1, 'g1', 100, true],
      [2, 'gm', 50, false],
    ]);
  });
});

describe.skipIf(!hasGolden('forecast'))('на фикстуре', () => {
  const D = hasGolden('forecast') ? fixture() : null!;
  const ctx = hasGolden('forecast') ? ctxOf(D) : null!;
  const all = () => selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME).A;
  const nm = (k: PlayerKey) => name(D, k);
  /** Даты игр игрока (без дублей), по возрастанию, и число его игр раньше даты. */
  const dates = (k: PlayerKey) =>
    [
      ...new Set(
        all()
          .filter((g) => g.seats.some((s) => s.k === k))
          .map((g) => g.date),
      ),
    ].sort();
  const before = (k: PlayerKey, d: string) => all().filter((g) => g.date < d && g.seats.some((s) => s.k === k)).length;
  const FAR = '2099-01-01';

  it('Еріх: 199 игр → первая же игра станет 200-й (сотня)', () => {
    const j = fcJubilees(all(), [4293, 5686], { G: 6, P: 8, today: FAR });
    const f = j.find((x) => x.k === 4293)!;
    expect(f).toMatchObject({ kind: 'g1', m: 200, big: true, type: 'Юбилей', cls: 'jb' });
    expect(text(f, nm)).toBe('Первая же сегодняшняя игра Еріх станет 200-й в клубе.');
    expect(j[0]).toBe(f);
  });

  it('KHARKIV: в день его 50-го вечера — «50-й игровой вечер»', () => {
    const today = dates(5686)[49]!;
    const j = fcJubilees(all(), [5686], { G: 4, P: 8, today });
    const f = j.find((x) => x.kind === 'ev')!;
    expect(f.m).toBe(50);
    expect(text(f, nm)).toBe('Сегодня у KHARKIV 50-й игровой вечер в клубе.');
  });

  it('«может сыграть»: до 100-й игры не хватает нескольких', () => {
    // первая дата Кайфовой, к которой у неё 91–98 игр: 100-я попадает в 10 игр вечера, но не первая
    const d = dates(5670).find((x) => before(5670, x) >= 91 && before(5670, x) <= 98)!;
    const n = before(5670, d);
    const f = fcJubilees(all(), [5670], { G: 10, P: 10, today: d }).find((x) => x.kind !== 'ev')!;
    expect(f).toMatchObject({ kind: 'gm', m: 100, big: true });
    expect(text(f, nm)).toBe(`Сегодня Кайфова может сыграть 100-ю игру в клубе — пока сыграно ${n}.`);
  });

  it('дубли fiim не считаются дважды', () => {
    // Легенда8 есть в играх fiim, продублированных на imafia: в сырых данных до даты игр больше, чем без дублей
    const key = makeKey(ctx),
      k = 5673;
    const d = dates(k).find((x) => before(k, x) >= 291)!;
    const n = before(k, d);
    const raw = D.G.filter((g) => g[4] < d && g[6].some((s) => key(s[0]) === k)).length;
    expect(raw).toBeGreaterThan(n);
    const f = fcJubilees(all(), [k], { G: 10, P: 10, today: d }).find((x) => x.kind !== 'ev')!;
    expect(f.m).toBe(300);
    expect(f.kind === 'g1' ? 299 : f.v.n).toBe(n);
  });
});
