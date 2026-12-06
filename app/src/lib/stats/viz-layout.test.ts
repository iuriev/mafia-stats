// Раскладка графиков «Визуализаций»: карта (точки, подписи), круг соседей, форма; календарь и мелочи viz.ts.
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, hasGolden } from '../../test/golden';
import { makeKey, name } from '../players';
import { selectGames } from '../select';
import { calYear, hue, partners, pk, rolling, seatShare, wedge } from './viz';
import { bubbleLayout, formLayout, scatterLayout } from './viz-layout';

const sel = () => {
  const D = fixture();
  const ctx = ctxOf(D);
  return { D, ...selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME) };
};

describe('мелочи', () => {
  it('hue: серый при малом числе игр, зелёный/красный по доле', () => {
    expect(hue(0.9, 2)).toContain('color-mix');
    expect(hue(0.9, 5)).toMatch(/^hsl\(140 /);
    expect(hue(0.1, 5)).toMatch(/^hsl\(355 /);
    expect(hue(0.5, 5)).toBe('hsl(140 8% 40%)');
  });
  it('wedge, pk, seatShare, rolling', () => {
    expect(wedge(0, 0, 1, 2, 0, Math.PI / 2)).toBe('M2.0,0.0 A2,2 0 0 1 0.0,2.0 L0.0,1.0 A1,1 0 0 0 1.0,0.0 Z');
    expect(pk('5686')).toBe(5686);
    expect(pk('f:Ник 1')).toBe('f:Ник 1');
    expect(seatShare({ n: 10, w: 7, k: 1 }, 'win')).toBe(0.7);
    expect(seatShare({ n: 10, w: 7, k: 1 }, 'fk')).toBeCloseTo(0.5);
    expect(seatShare({ n: 0, w: 0, k: 0 }, 'fk')).toBe(0);
    const g = (won: boolean) => ({ date: '2026-01-01', won });
    expect(rolling([g(true), g(false), g(true)], 2).map((p) => p[1])).toEqual([0.5, 0.5]);
    expect(rolling([g(true)], 5)).toEqual([['2026-01-01', 1, 0]]);
  });
  it('calYear: 2026 начинается в четверг, 365 дней, месяцы по неделям', () => {
    const Y = calYear('2026', { '2026-01-01': [2, 1], '2026-12-31': [3, 3] });
    expect(Y.cells).toHaveLength(365);
    expect(Y.cells[0]).toMatchObject({ key: '2026-01-01', col: 0, row: 3, o: [2, 1] });
    expect(Y.cells.at(-1)).toMatchObject({ key: '2026-12-31', row: 3 });
    expect([Y.ev, Y.gg, Y.ww]).toEqual([2, 5, 4]);
    expect(Y.months[0]).toBe(0);
    expect(Y.months[11]).toBe(48);
    expect(calYear('2024', {}).cells).toHaveLength(366);
  });
});

describe.skipIf(!hasGolden('viz'))('карта «с ним и против»', () => {
  it('точки в поле графика, подписи не выходят за поле и не пересекаются', () => {
    const { D, M } = sel();
    const L = partners(M, D.ME);
    const AV = M.filter((g) => g.won).length / M.length;
    for (const [W, H, vmin] of [
      [1000, 760, 20],
      [390, 520, 5],
      [800, 700, 5],
    ] as const) {
      const S = scatterLayout(L, AV, W, H, vmin, (k) => name(D, k).length)!;
      expect(S.NAR).toBe(W < 560);
      expect(S.pts.length).toBeGreaterThan(0);
      expect(S.pts.length).toBeLessThanOrEqual(60);
      for (const p of S.pts) {
        expect(p.sn).toBeGreaterThanOrEqual(3);
        expect(p.n).toBeGreaterThanOrEqual(vmin);
        expect(p.px).toBeGreaterThanOrEqual(S.l - 1e-6);
        expect(p.px).toBeLessThanOrEqual(W - S.r + 1e-6);
      }
      // порядок отрисовки — по убыванию радиуса
      expect(S.pts.map((p) => p.r)).toEqual([...S.pts.map((p) => p.r)].sort((a, b) => b - a));
      if (S.NAR) expect(S.labels.length).toBeLessThanOrEqual(12);
      expect(S.labels.length).toBeGreaterThan(0);
      const box = (lb: { k: unknown; x: number; y: number }) => {
        const w = name(D, lb.k as never).length * (S.NAR ? 6.4 : 7.2) + 4;
        return [lb.x, lb.y - 14, lb.x + w, lb.y] as const;
      };
      const bs = S.labels.map(box);
      for (const [a, , c, d] of bs) {
        expect(a).toBeGreaterThanOrEqual(S.l);
        expect(c).toBeLessThanOrEqual(W - S.r);
        expect(d).toBeLessThanOrEqual(H - S.b);
      }
      for (let i = 0; i < bs.length; i++)
        for (let j = i + 1; j < bs.length; j++) {
          const p = bs[i]!,
            q = bs[j]!;
          expect(p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1]).toBe(false);
        }
      // детерминированность
      expect(scatterLayout(L, AV, W, H, vmin, (k) => name(D, k).length)!.labels).toEqual(S.labels);
    }
  });
  it('нет подходящих партнёров — null', () => {
    const { D, M } = sel();
    expect(scatterLayout(partners(M, D.ME), 0.5, 800, 600, 100000, () => 5)).toBeNull();
    expect(scatterLayout([], 0.5, 800, 600, 5, () => 5)).toBeNull();
  });
});

describe.skipIf(!hasGolden('viz'))('круг соседей', () => {
  // 300 шагов не гарантируют полного расталкивания (как и в старом коде) — проверяем, что центры не спрятаны.
  it('40 кружков, детерминированно, центр каждого виден, у центра', () => {
    const { D, M } = sel();
    const L = partners(M, D.ME);
    const B = bubbleLayout(L, 640, 640);
    expect(B).toHaveLength(Math.min(40, L.length));
    expect(bubbleLayout(L, 640, 640)).toEqual(B);
    expect(B[0]!.r).toBeCloseTo(640 / 11);
    for (let i = 0; i < B.length; i++)
      for (let j = i + 1; j < B.length; j++) {
        const a = B[i]!,
          c = B[j]!;
        expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThan(Math.max(a.r, c.r));
      }
    for (const b of B) expect(Math.hypot(b.x - 320, b.y - 320)).toBeLessThan(400);
    expect(bubbleLayout([], 640, 640)).toEqual([]);
  });
});

describe.skipIf(!hasGolden('viz'))('форма', () => {
  it('ось дат по всем играм, линия по выбранной роли; мало игр — null', () => {
    const { M } = sel();
    const F = formLayout(M, M, 20, 1000, 380)!;
    expect(F.P).toEqual(rolling(M, 20));
    expect(F.x(M[0]!.date)).toBe(F.l);
    expect(F.x(M.at(-1)!.date)).toBeCloseTo(1000 - F.r);
    expect(F.y(1)).toBe(F.tp);
    expect(F.y(0)).toBe(380 - F.b);
    expect(F.best[1]).toBe(Math.max(...F.P.map((p) => p[1])));
    expect(F.hover.length).toBeLessThanOrEqual(81);
    expect(F.years.length).toBeGreaterThan(0);
    expect(formLayout(M, M.slice(0, 5), 10, 1000, 380)).toBeNull();
  });
});
