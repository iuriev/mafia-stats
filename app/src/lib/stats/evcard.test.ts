// «Карточка вечера»: места по баллам imafia и победы по ролям, факты (серия за вечер, идеальный вечер, рекорд клуба, юбилей, лучший дополнительный балл), соседние вечера.
import i18n from '../../i18n';
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture } from '../../test/golden';
import { makeKey, name } from '../players';
import { selectGames } from '../select';
import type { Game, PlayerKey, Role, Seat } from '../types';
import { evening, eveningDates, eveningFacts, factText, JUBILEE, standings } from './evcard';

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

  it('серия побед внутри вечера (от 4, длинные — первыми), идеальный вечер, рекорд клуба «идеальных вечеров», лучший дополнительный балл', () => {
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
      { t: 'ex', k: 3, v: 0.7, no: String(seq - 4) },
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

describe('factText', () => {
  const nm = (k: PlayerKey) => 'N' + String(k);
  it('подпись, игрок, значение для каждого вида факта', () => {
    expect(factText({ t: 'club', rec: 'perfect', k: 1, v: 3 }, t, nm)).toEqual({ label: 'Рекорд клуба: идеальный вечер', who: 'N1', value: '3 раза' });
    expect(factText({ t: 'streak', k: 2, v: 5 }, t, nm)).toEqual({ label: 'Серия побед за вечер', who: 'N2', value: '5 побед подряд' });
    expect(factText({ t: 'perfect', k: 3, v: 4 }, t, nm).value).toBe('4 из 4 побед');
    expect(factText({ t: 'jubilee', k: 4, v: 200 }, t, nm)).toEqual({ label: 'Юбилейная игра', who: 'N4', value: '200-я игра в клубе' });
    expect(factText({ t: 'ex', k: 5, v: 0.8, no: '191' }, t, nm)).toEqual({
      label: 'Больше всего дополнительных баллов за игру',
      who: 'N5',
      value: '+0.8 в игре №191',
    });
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
    for (const d of ds) {
      const e = evening(A, d)!;
      games += e.games.length;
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
  });
});
