// Лучшие места по проценту побед: топ-3 с равными, порог по числу игр.
import { describe, expect, it } from 'vitest';
import { BEST_MIN, bestIdx } from './seats';

const r = (n: number, w: number) => ({ n, w });

describe('bestIdx', () => {
  it('три лучших по проценту; равные с третьим — тоже', () => {
    expect([...bestIdx([r(10, 5), r(10, 8), r(10, 6), r(10, 7), r(10, 1)])].sort()).toEqual([1, 2, 3]);
    expect([...bestIdx([r(10, 5), r(10, 8), r(10, 6), r(10, 7), r(10, 6)])].sort()).toEqual([1, 2, 3, 4]);
  });
  it('места меньше чем с BEST_MIN играми не считаются; мало мест — без подсветки', () => {
    expect([...bestIdx([r(BEST_MIN - 1, 4), r(10, 8), r(10, 6), r(10, 7), r(10, 1)])].sort()).toEqual([1, 2, 3]);
    expect(bestIdx([r(10, 8), r(10, 6), r(10, 7), r(2, 2), r(0, 0)]).size).toBe(0);
  });
});
