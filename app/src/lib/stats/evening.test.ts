// «Игры за вечер»: порядок внутри вечера, разрез после победы/поражения, ожидание по ролям, порог «заметно».
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, FIXTURE } from '../../test/golden';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { MyGame, Role } from '../types';
import { eveningStats } from './evening';

const mk = (date: string, no: string, role: Role, won: boolean, src: 'i' | 'f' = 'i'): MyGame =>
  ({ id: src + date + no, src, kind: 'c', no, date, win: 1, seats: [], mi: 0, role, won, ex: 0, fk: 0, bm: null }) as MyGame;
const row = (rs: ReturnType<typeof eveningStats>, k: string) => rs.find((r) => r.k === k)!;
const nVen = (M: MyGame[]) => new Set(M.map((g) => g.src + g.date)).size;

describe('eveningStats', () => {
  it('порядок по номеру числовой («9» раньше «10»), суммы групп сходятся', () => {
    // вечер 1: 10 (победа), 9 (поражение), 1.1 (победа) → по порядку 1.1, 9, 10
    const M = [mk('2026-01-01', '10', 1, true), mk('2026-01-01', '9', 1, false), mk('2026-01-01', '1.1', 1, true), mk('2026-01-02', '5', 3, false)];
    const rs = eveningStats(M);
    expect(rs.map((r) => r.k)).toEqual(['1', '2', '3', '4+', 'afterW', 'afterL']);
    expect(row(rs, '1').n).toBe(2); // 1.1 и одиночная игра второго вечера
    expect(row(rs, '2').w).toBe(0); // вторая игра — «9», поражение
    expect(row(rs, '3').w).toBe(1); // третья — «10», победа
    expect(row(rs, 'afterW')).toMatchObject({ n: 1, w: 0 }); // «9» после победы в «1.1»
    expect(row(rs, 'afterL')).toMatchObject({ n: 1, w: 1 }); // «10» после поражения в «9»
    expect(rs.slice(0, 4).reduce((s, r) => s + r.n, 0)).toBe(M.length);
    expect(row(rs, 'afterW').n + row(rs, 'afterL').n).toBe(M.length - nVen(M));
  });

  it('роль со 100% побед: z конечен (0), без NaN', () => {
    const rs = eveningStats([mk('2026-01-01', '1', 2, true), mk('2026-01-01', '2', 2, true)]);
    for (const r of rs) expect(Number.isFinite(r.z)).toBe(true);
    expect(row(rs, '2')).toMatchObject({ n: 1, z: 0, notable: false });
  });

  it('«заметно» только при |z| ≥ 2 и n ≥ 10', () => {
    // 20 вечеров по 2 игры мирным: первая всегда проигрыш, вторая всегда победа → p=0.5, z(1) = −√20/... ≈ −4.5
    const M: MyGame[] = [];
    for (let d = 1; d <= 20; d++) M.push(mk(`2026-01-${String(d).padStart(2, '0')}`, '1', 1, false), mk(`2026-01-${String(d).padStart(2, '0')}`, '2', 1, true));
    const rs = eveningStats(M);
    expect(row(rs, '1').notable).toBe(true);
    expect(row(rs, '1').z).toBeLessThan(-2);
    expect(row(rs, '2').notable).toBe(true);
    // те же отклонения на 4 вечерах: n < 10 → не заметно
    const rs4 = eveningStats(M.slice(0, 8));
    expect(row(rs4, '1').notable).toBe(false);
  });

  it.skipIf(!existsSync(FIXTURE))('фикстура, игрок 5686: группы покрывают все его игры', () => {
    const D = fixture();
    const { M } = selectGames(D, makeKey(ctxOf(D)), { src: 'all', per: 'all' }, 5686);
    expect(M.some((g) => g.src === 'f') && M.some((g) => g.src === 'i')).toBe(true); // архив fiim учтён через связь ников
    const rs = eveningStats(M);
    expect(rs.slice(0, 4).reduce((s, r) => s + r.n, 0)).toBe(M.length);
    expect(row(rs, 'afterW').n + row(rs, 'afterL').n).toBe(M.length - nVen(M));
    expect(rs.reduce((s, r) => s + r.e, 0)).toBeGreaterThan(0);
  });
});
