// Разбор протоколов emotion.games (scripts/update-emotion.mjs) и автоматическая связь игроков (scripts/build-data.mjs).
// Запускается вместе с тестами интерфейса (vite.config.ts → test.include).
import { describe, expect, it } from 'vitest';
import { E0, linkEmotion } from './build-data.mjs';
import { eventGames, gameOf, seatOf, tournamentGames } from './update-emotion.mjs';
import { E0 as appE0 } from '../app/src/lib/types';

const ROLES = ['red', 'black', 'red', 'red', 'sheriff', 'red', 'don', 'red', 'black', 'red'];
/** Строки протокола вечера клуба: points, best_move, core_five_hint. */
const evRows = (ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) =>
  ids.map((id, i) => ({
    place: i + 1,
    profile_id: id,
    nickname: 'P' + id,
    role: ROLES[i],
    killed_first: i === 0 ? 1 : 0,
    best_move: 0,
    points: i === 0 ? 1.4 : 0,
  }));
/** Строки протокола турнира: plus/minus/core five, с коэффициентом k и без него. */
const tRows = (ids) =>
  ids.map((id, i) => ({
    place: i + 1,
    profile_id: id,
    nickname: 'T' + id,
    role: ROLES[i],
    killed_first: i === 2,
    points: 9,
    plus_points: 0.65,
    plus_points_base: 0.5,
    minus_points: 0,
    minus_points_base: i === 1 ? 0.3 : 0,
    core_five_hint: i === 2 ? 0.35 : null,
    core_five_hint_base: i === 2 ? 0.25 : null,
  }));

describe('протокол emotion → игра', () => {
  it('E0 одинаков в сборке и в приложении', () => expect(E0).toBe(appE0));

  it('место: роль, доп = баллы − балл за победу (вечер)', () => {
    expect(seatOf({ profile_id: 7, role: 'red', points: 1.4, killed_first: 1 }, 1)).toEqual([7, 1, null, 0.4, 1, null]);
    expect(seatOf({ profile_id: 7, role: 'don', points: 0.3 }, 1)).toEqual([7, 4, null, 0.3, 0, null]);
    expect(seatOf({ profile_id: 7, role: 'black', points: 1 }, 0)).toEqual([7, 3, null, 1, 0, null]);
    expect(seatOf({ profile_id: 7, role: 'joker' }, 1)).toBeNull();
    expect(seatOf({ profile_id: 0, role: 'red' }, 1)).toBeNull();
  });

  it('место в турнире: плюсы − штрафы + core five, без коэффициента k (поля *_base)', () => {
    const [a, b, c] = tRows([1, 2, 3]);
    expect(seatOf(a, 1)[3]).toBe(0.5);
    expect(seatOf(b, 1)[3]).toBe(0.2);
    expect(seatOf(c, 1)).toEqual([3, 1, null, 0.75, 1, null]);
    expect(seatOf({ profile_id: 4, role: 'red', plus_points: 0.4, minus_points: 0.1 }, 2)[3]).toBe(0.3);
  });

  it('игра: 10 мест по слотам, итог; неполная — null', () => {
    const g = gameOf({ id: 77, kind: 'c', date: '2026-12-08', result: 'black', rows: evRows(), src: 'c1' });
    expect(g).toMatchObject({ id: 'e77', kind: 'c', no: '77', date: '2026-12-08', win: 2, src: 'c1' });
    expect(g.seats.map((s) => s[1])).toEqual([1, 3, 1, 1, 2, 1, 4, 1, 3, 1]);
    expect(gameOf({ id: 1, kind: 'c', date: 'x', result: 'draw', rows: evRows() }).win).toBe(0);
    expect(gameOf({ id: 1, kind: 'c', date: 'x', result: null, rows: evRows() })).toBeNull();
    expect(gameOf({ id: 1, kind: 'c', date: 'x', result: 'red', rows: evRows().slice(1) })).toBeNull();
    expect(gameOf({ id: 1, kind: 'c', date: 'x', result: 'red', rows: evRows([1, 1, 3, 4, 5, 6, 7, 8, 9, 10]) })).toBeNull();
    const twice = evRows();
    twice[1].place = 1;
    expect(gameOf({ id: 1, kind: 'c', date: 'x', result: 'red', rows: twice })).toBeNull();
  });

  it('вечер клуба: игры и ники', () => {
    const ev = {
      event: { id: 5, start_date: '2026-12-08T19:00:00.000Z' },
      tables: [
        {
          sessions: [
            { game_id: 9, result: 'red', rows: evRows() },
            { game_id: 10, result: null, rows: evRows() },
          ],
        },
      ],
    };
    const r = eventGames(ev);
    expect(r.games.map((g) => [g.id, g.date, g.src])).toEqual([['e9', '2026-12-08', 'c5']]);
    expect(r.players[3]).toBe('P3');
    expect(eventGames({ event: ev.event }).games).toEqual([]);
  });

  it('турнир: только законченные столы, где есть кто-то из своих', () => {
    const table = (gid, ids, finished = 1) => ({ finished, game_result: 'red', game_board: { game_id: gid, rows: tRows(ids) } });
    const tab = {
      tournament_id: 705,
      qualifiers: { lines: [{ tables: [table(1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), table(2, [21, 22, 23, 24, 25, 26, 27, 28, 29, 30])] }] },
      finals: { lines: [{ tables: [table(3, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0), { finished: 1 }] }] },
    };
    const r = tournamentGames(tab, '2026-07-26', new Set([5]));
    expect(r.games.map((g) => [g.id, g.kind, g.src])).toEqual([['e1', 't', 't705']]);
    expect(Object.keys(r.players)).toHaveLength(10);
  });
});

describe('автоматическая связь игроков emotion', () => {
  const PL = { 1: 'Скорпіон', 2: 'Amber', 3: 'Yagami', 4: 'Двійник', 5: 'двійник' };
  const fi = { nicks: ['Ягамі', 'Lisa'], map: { Ягамі: [3, 'nick'], Lisa: [6, 'likely'] } };

  it('только члены клубов; ник imafia или связанный ник fiim; неоднозначное — без связи', () => {
    const em = {
      players: { 95: 'Скорпіон', 22: 'amber ', 40: 'Ягамі', 41: 'Двійник', 42: 'Чужий', 43: 'Amber', 44: 'Lisa' },
      members: [95, 22, 40, 41, 42, 44],
    };
    expect(linkEmotion(em, PL, fi, {})).toEqual({ 95: [1, 'nick'], 22: [2, 'nick'], 40: [3, 'nick'] });
    // правка ника fiim важнее автоматической связи; null — отвязать
    expect(linkEmotion(em, PL, fi, { Lisa: 6, Ягамі: 1 })).toEqual({ 95: [1, 'likely'], 22: [2, 'nick'], 40: [1, 'likely'], 44: [6, 'nick'] });
    expect(linkEmotion({ players: { 1: 'Amber' } }, PL, fi, {})).toEqual({});
  });
});
