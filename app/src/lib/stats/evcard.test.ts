// «Карточка вечера»: места по баллам imafia, факты (рекорд клуба, личный, идеальный вечер, юбилей, лучший доп), соседние вечера.
import i18n from '../../i18n';
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture } from '../../test/golden';
import { makeKey, name } from '../players';
import { selectGames } from '../select';
import type { Game, PlayerKey, Role, Seat } from '../types';
import { type EvFact, evening, eveningDates, eveningFacts, factText, JUBILEE, standings } from './evcard';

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
const winOnly = (f: EvFact) => f.t !== 'club' || f.rec === 'winStreak';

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

  it('рекорд клуба, личный рекорд (≥5 подряд, длинные — первыми), идеальный вечер, лучший доп', () => {
    const A: Game[] = [];
    // до вечера: у 1 серия 6 (рекорд клуба), у 2 — 2, у 3 — 4
    for (let i = 0; i < 6; i++)
      A.push(
        G('2026-02-01', 1, [[1, 1, 2], ...(i < 2 ? [[2, 1, 2] as [PlayerKey, Role, number]] : []), ...(i < 4 ? [[3, 1, 2] as [PlayerKey, Role, number]] : [])]),
      );
    A.push(
      G('2026-02-01', 2, [
        [2, 1, 1],
        [3, 1, 1],
        [1, 1, 1],
      ]),
    );
    // вечер: 2 выигрывает 7 подряд (рекорд клуба 7 > 6), 3 — 5 подряд (личный рекорд), лучший доп — 0.7 у 3 в первой игре
    for (let i = 0; i < 7; i++)
      A.push(G('2026-02-03', 1, [[2, 1, 2, i === 3 ? 0.7 : 0], ...(i < 5 ? [[3, 1, 2, i === 0 ? 0.7 : 0] as [PlayerKey, Role, number, number]] : [])]));
    // на короткой истории бьются и рекорды «недель подряд» / «идеальных вечеров» — здесь смотрим серии
    const f = eveningFacts(A, '2026-02-03').filter(winOnly);
    expect(f).toEqual([
      { t: 'club', rec: 'winStreak', k: 2, v: 7 },
      { t: 'personal', rec: 'winStreak', k: 3, v: 5 },
      { t: 'perfect', k: 2, v: 7 },
      { t: 'perfect', k: 3, v: 5 },
      { t: 'ex', k: 3, v: 0.7, no: String(seq - 6) },
    ]);
  });

  it('личные рекорды — по убыванию серии; уже был такой же — не факт', () => {
    const A: Game[] = [];
    for (let i = 0; i < 5; i++) A.push(G('2026-03-01', 1, [[9, 1, 2]]));
    A.push(G('2026-03-01', 2, [[9, 1, 1]]));
    for (let i = 0; i < 6; i++) A.push(G('2026-03-02', 1, [[1, 1, 2], ...(i < 5 ? [[9, 1, 2] as [PlayerKey, Role, number]] : [])]));
    A.push(
      G('2026-03-02', 2, [
        [1, 1, 1],
        [9, 1, 1],
      ]),
    );
    const f = eveningFacts(A, '2026-03-02').filter((x) => x.t === 'personal' || (x.t === 'club' && x.rec === 'winStreak'));
    // у 9 серия 5 = прошлому рекорду → не факт; у 1 серия 6 — рекорд клуба
    expect(f).toEqual([{ t: 'club', rec: 'winStreak', k: 1, v: 6 }]);
  });

  it('юбилей: сотая игра игрока выпала на вечер; история fiim тоже считается', () => {
    const A: Game[] = [];
    for (let i = 0; i < JUBILEE - 2; i++) A.push(G('2025-01-01', 2, [[7, 1, null]], 'f'));
    A.push(G('2026-04-01', 2, [[7, 1, 1]]), G('2026-04-01', 2, [[7, 1, 1]]), G('2026-04-01', 2, [[7, 1, 1]]));
    expect(eveningFacts(A, '2026-04-01').filter(winOnly)).toEqual([{ t: 'jubilee', k: 7, v: 100 }]);
    // рекорд клуба «недель подряд» на пустой истории — тоже факт
    expect(eveningFacts(A, '2026-04-01')[0]).toEqual({ t: 'club', rec: 'weekStreak', k: 7, v: 2 });
  });
});

describe('factText', () => {
  const nm = (k: PlayerKey) => 'N' + String(k);
  it('подпись, игрок, значение для каждого вида факта', () => {
    expect(factText({ t: 'club', rec: 'winStreak', k: 1, v: 7 }, t, nm)).toEqual({ label: 'Рекорд клуба: серия побед подряд', who: 'N1', value: '7 игр' });
    expect(factText({ t: 'personal', rec: 'winStreak', k: 2, v: 5 }, t, nm).label).toBe('Личный рекорд: серия побед подряд');
    expect(factText({ t: 'perfect', k: 3, v: 4 }, t, nm).value).toBe('4 из 4 побед');
    expect(factText({ t: 'jubilee', k: 4, v: 200 }, t, nm)).toEqual({ label: 'Юбилейная игра', who: 'N4', value: '200-я игра в клубе' });
    expect(factText({ t: 'ex', k: 5, v: 0.8, no: '191' }, t, nm).value).toBe('+0.8 в игре №191');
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
    }
    expect(games).toBe(A.filter((g) => g.src === 'i').length);
    expect(name(D, evening(A, ds.at(-1)!)!.rows[0]!.k)).toBeTruthy();
  });
});
