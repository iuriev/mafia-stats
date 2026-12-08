// «Карточка вечера»: места по баллам imafia и победы по ролям, факты (серия за вечер, идеальный вечер, рекорд клуба, юбилей), соседние вечера.
import i18n from '../../i18n';
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture } from '../../test/golden';
import { makeKey, name } from '../players';
import { selectGames } from '../select';
import type { Game, PlayerKey, Role, Seat } from '../types';
import { evening, eveningDates, eveningFacts, eveningIds, factText, JUBILEE, parseEvId, splitTables, standings } from './evcard';

let seq = 0;
/** Игра imafia: места — [ключ, роль, баллы, доп?]; win 1 — город, 2 — мафия. */
const G = (date: string, win: 1 | 2, seats: [PlayerKey, Role, (number | null)?, number?][], src: 'i' | 'f' = 'i', no = String(++seq)): Game => ({
  id: 'g' + seq,
  src,
  kind: 'c',
  no,
  date,
  win,
  seats: seats.map(([k, r, pts = null, ex = 0]): Seat => ({ k, r, pts, ex, fk: 0, bm: null })),
});
const t = i18n.getFixedT('ru');

describe('standings', () => {
  it('баллы = основные + доп; при равенстве — победы, потом меньше игр; равные делят место', () => {
    const A = [
      G('2026-12-01', 1, [
        [1, 1, 2, 0.5],
        [2, 3, 1, 0],
        [3, 1, 2, 0],
        [4, 1, null, 0.3],
      ]),
      G('2026-12-01', 2, [
        [2, 3, 2, 0.5],
        [3, 1, 1, 0.5],
        [5, 1, 1, -0.2],
      ]),
    ];
    const r = standings(A);
    expect(r.find((x) => x.k === 2)!.roles).toEqual([
      [0, 0],
      [0, 0],
      [1, 2],
      [0, 0],
    ]);
    expect(r.map((x) => [x.k, x.place, x.pts, x.wins, x.games, x.ex])).toEqual([
      [2, 1, 3.5, 1, 2, 0.5],
      [3, 1, 3.5, 1, 2, 0.5],
      [1, 3, 2.5, 1, 1, 0.5],
      [5, 4, 0.8, 0, 1, -0.2],
      [4, 5, 0.3, 1, 1, 0.3],
    ]);
    // 2 и 3: одинаково баллов, побед и игр — одно место
    const tie = standings([
      G('2026-12-01', 1, [
        [1, 1, 2],
        [2, 1, 2],
        [3, 3, 1],
      ]),
    ]);
    expect(tie.map((x) => x.place)).toEqual([1, 1, 3]);
  });
});

describe('evening / eveningFacts', () => {
  it('нет игр imafia в этот день — null; даты вечеров только imafia; соседние вечера', () => {
    const A = [G('2026-01-01', 1, [[1, 1, 2]], 'f'), G('2026-01-02', 1, [[1, 1, 2]]), G('2026-01-05', 2, [[1, 1, 1]])];
    expect(eveningDates(A)).toEqual(['2026-01-02', '2026-01-05']);
    expect(evening(A, '2026-01-01')).toBeNull();
    const e = evening(A, '2026-01-02')!;
    expect([e.prev, e.next, e.city, e.maf, e.games.length]).toEqual([null, '2026-01-05', 1, 0, 1]);
    expect(evening(A, '2026-01-05')!.prev).toBe('2026-01-02');
    expect(eveningFacts(A, '2026-01-01')).toEqual([]);
  });

  it('серия побед внутри вечера (от 4, длинные — первыми), идеальный вечер, рекорд клуба «идеальных вечеров»', () => {
    const A: Game[] = [];
    // вечер: 1 — 5 из 5 (идеальный); 2 — 4 подряд, потом поражение; 3 — 2 подряд, поражение, 2 подряд (нет серии)
    for (let i = 0; i < 5; i++) {
      const lost3 = i === 2;
      A.push(
        G('2026-02-03', 1, [
          [1, 1, 2, i === 3 ? 0.7 : 0],
          [2, i === 4 ? 3 : 1, 2],
          [3, lost3 ? 3 : 1, 2, i === 0 ? 0.7 : 0],
        ]),
      );
    }
    const f = eveningFacts(A, '2026-02-03');
    expect(f).toEqual([
      { t: 'club', rec: 'perfect', k: 1, v: 1 },
      { t: 'streak', k: 2, v: 4 },
      { t: 'perfect', k: 1, v: 5 },
    ]);
  });

  it('серия, начатая в прошлые вечера, — не факт; рекорды «подряд» через вечера — не факты', () => {
    const A: Game[] = [];
    for (let i = 0; i < 8; i++) A.push(G('2026-03-01', 1, [[9, 1, 2]]));
    A.push(G('2026-03-02', 1, [[9, 1, 2]]), G('2026-03-02', 1, [[9, 1, 2]]), G('2026-03-02', 2, [[9, 1, 1]]));
    // общая серия 10 подряд, но за вечер — только 2; рекорд клуба «серия побед» и «недель подряд» сюда не идут
    expect(eveningFacts(A, '2026-03-02')).toEqual([]);
  });

  it('юбилей: сотая игра игрока выпала на вечер; история fiim тоже считается', () => {
    const A: Game[] = [];
    for (let i = 0; i < JUBILEE - 2; i++) A.push(G('2025-01-01', 2, [[7, 1, null]], 'f'));
    A.push(G('2026-04-01', 2, [[7, 1, 1]]), G('2026-04-01', 2, [[7, 1, 1]]), G('2026-04-01', 2, [[7, 1, 1]]));
    expect(eveningFacts(A, '2026-04-01')).toEqual([{ t: 'jubilee', k: 7, v: 100 }]);
  });
});

describe('столы вечера', () => {
  /** Стол из 10 игроков base..base+9; swap — заменить игрока с индексом i на другого. */
  const T = (date: string, base: number, no: string, swap: [number, PlayerKey][] = [], win: 1 | 2 = 1) =>
    G(
      date,
      win,
      Array.from({ length: 10 }, (_, i): [PlayerKey, Role, number] => [swap.find(([j]) => j === i)?.[1] ?? base + i, i < 3 ? 3 : 1, 1]),
      'i',
      no,
    );

  it('два стола вперемешку по номерам, с заменой; у каждого — свои места и счёт; голая дата — стол игрока', () => {
    const d = '2026-05-06';
    const A = [T(d, 100, '1'), T(d, 200, '2', [], 2), T(d, 100, '3', [[0, 300]]), T(d, 200, '4', [], 2), T(d, 100, '5', [[9, 200]]), T(d, 200, '6', [], 2)];
    expect(splitTables(A.filter((g) => g.date === d)).map((t) => t.map((g) => g.no))).toEqual([
      ['1', '3', '5'],
      ['2', '4', '6'],
    ]);
    expect(eveningIds(A)).toEqual([`${d}-1`, `${d}-2`]);
    const e2 = evening(A, `${d}-2`)!;
    expect([e2.id, e2.table, e2.tables, e2.rows.length, e2.city, e2.maf]).toEqual([`${d}-2`, 2, [`${d}-1`, `${d}-2`], 10, 0, 3]);
    expect(evening(A, `${d}-1`)!.rows.length).toBe(12);
    expect(evening(A, d)!.id).toBe(`${d}-1`);
    expect(evening(A, d, 205)!.id).toBe(`${d}-2`);
    expect(evening(A, d, 999)!.id).toBe(`${d}-1`);
    expect(evening(A, `${d}-3`)).toBeNull();
  });

  it('стол за вечер один (с заменами) или составы перемешаны каждую игру — одна карточка', () => {
    const one = [T('2026-05-07', 1, '1'), T('2026-05-07', 1, '2', [[0, 50]]), T('2026-05-07', 1, '3', [[1, 51]])];
    expect(splitTables(one)).toHaveLength(1);
    const e = evening(one, '2026-05-07')!;
    expect([e.id, e.table, e.tables, e.rows.length]).toEqual(['2026-05-07', 0, ['2026-05-07'], 12]);
    expect(evening(one, '2026-05-07-1')).toBeNull();
    // пересадка: группы по 1–2 игры — не столы
    const mix = [T('2026-05-08', 1, '1'), T('2026-05-08', 11, '2'), T('2026-05-08', 6, '3'), T('2026-05-08', 16, '4')];
    expect(splitTables(mix)).toHaveLength(1);
    expect(eveningIds(mix)).toEqual(['2026-05-08']);
  });

  it('parseEvId', () => {
    expect(parseEvId('2026-12-02')).toEqual({ date: '2026-12-02', table: 0 });
    expect(parseEvId('2026-12-02-2')).toEqual({ date: '2026-12-02', table: 2 });
    expect(parseEvId('x')).toEqual({ date: '', table: 0 });
  });
});

describe('factText', () => {
  const nm = (k: PlayerKey) => 'N' + String(k);
  it('подпись, игрок, значение для каждого вида факта', () => {
    expect(factText({ t: 'club', rec: 'perfect', k: 1, v: 3 }, t, nm)).toEqual({ label: 'Рекорд клуба: идеальный вечер', who: 'N1', value: '3 раза' });
    expect(factText({ t: 'streak', k: 2, v: 5 }, t, nm)).toEqual({ label: 'Серия побед за вечер', who: 'N2', value: '5 побед подряд' });
    expect(factText({ t: 'perfect', k: 3, v: 4 }, t, nm).value).toBe('4 из 4 побед');
    expect(factText({ t: 'jubilee', k: 4, v: 200 }, t, nm)).toEqual({ label: 'Юбилейная игра', who: 'N4', value: '200-я игра в клубе' });
  });
});

describe('на данных клуба (фикстура)', () => {
  it('все вечера imafia считаются; MVP — первое место; сумма игр сходится', () => {
    const D = fixture();
    const ctx = ctxOf(D);
    const { A } = selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME);
    const ds = eveningDates(A);
    expect(ds.length).toBeGreaterThan(30);
    let games = 0;
    const ids = eveningIds(A);
    // два стола 02.12.2026: игры 183–186 и 187–190
    expect(ids.filter((x) => x.startsWith('2026-12-02'))).toEqual(['2026-12-02-1', '2026-12-02-2']);
    for (const id of ids) {
      const e = evening(A, id)!;
      expect(e.id).toBe(id);
      games += e.games.length;
      // стол — один состав: с первой игрой стола совпадает не меньше 6 игроков в каждой игре (вечер с пересадкой — не делится)
      const first = new Set(e.games[0]!.seats.map((s) => s.k));
      if (e.table) for (const g of e.games) expect(g.seats.filter((s) => first.has(s.k)).length).toBeGreaterThanOrEqual(6);
      expect(e.rows[0]!.place).toBe(1);
      expect(e.rows.reduce((s, r) => s + r.games, 0)).toBe(e.games.length * 10);
      // по ролям: игр и побед столько же, сколько всего
      for (const r of e.rows) {
        expect(r.roles.reduce((s, [, n]) => s + n, 0)).toBe(r.games);
        expect(r.roles.reduce((s, [w]) => s + w, 0)).toBe(r.wins);
      }
    }
    expect(games).toBe(A.filter((g) => g.src === 'i').length);
    expect(name(D, evening(A, ds.at(-1)!)!.rows[0]!.k)).toBeTruthy();
    expect(ids.length).toBeGreaterThan(ds.length);
  });
});
