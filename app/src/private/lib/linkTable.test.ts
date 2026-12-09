// Таблица «Ники»: игрок imafia ↔ ники fiim и игроки emotion — похожесть, предложения, правки.
import { describe, expect, it } from 'vitest';
import { makeKey } from '../../lib/players';
import { E0, type NickCtx, type RawData, type RawSeat } from '../../lib/types';
import { cleanNick, linkChoose, linkFilter, linkKpis, linkRows, nickSim, ownKeys, SUGGEST, srcApis } from './linkTable';

const seat = (p: number): RawSeat => [p, 1, null, 0, 0, null];
const D: RawData = {
  PL: { 1: 'Білка VN', 2: 'Пані Лейла', 3: 'KHARKIV', 4: 'Нікого' },
  FN: ['Білка', 'Лейла', 'Kharkiv', 'Хтось'],
  FM: { Білка: [1, 'nick'], Лейла: [2, 'likely'] },
  FS: { Білка: [5, '2025-01-01', '2025-06-01'], Лейла: [2, '2025-01-01', '2025-02-01'], Kharkiv: [9, '2024-01-01', '2024-02-01'] },
  EP: { 10: 'Білка', 11: 'Лейла', 12: 'Bilka', 13: 'Інший', 14: '' },
  EM: { 10: [1, 'nick'] },
  ES: { 10: [40, '2025-01-01', '2026-12-01'], 11: [7, '2025-01-01', '2026-12-01'], 12: [3, '2025-01-01', '2025-02-01'] },
  ME: 3,
  updated: '2026-12-01',
  G: [
    ['i1', 'i', 'c', '1', '2026-11-01', 1, [seat(1), seat(2), seat(3), seat(3)], 0],
    ['i2', 'i', 'c', '2', '2026-11-03', 1, [seat(1), seat(4)], 0],
    ['f1', 'f', 'c', '7', '2025-01-01', 1, [seat(-1), seat(-2)], 0],
    ['e1', 'e', 'c', '9', '2026-12-01', 1, [seat(-(E0 + 10)), seat(-(E0 + 11))], 0],
  ],
};
const ctx = (OV: NickCtx['OV'] = {}, v = 0): NickCtx => ({ D, OV, v });

describe('похожесть ников', () => {
  it('приписки VN и в скобках не мешают; латиница и кириллица', () => {
    expect(cleanNick('Білка VN')).toBe('Білка');
    expect(cleanNick('Bloom_vn')).toBe('Bloom');
    expect(cleanNick('Тато (Вінниця)')).toBe('Тато');
    expect(cleanNick('VN')).toBe('VN');
    expect(nickSim('Білка VN', 'білка')).toBe(1.01);
    expect(nickSim('Mediatorka', 'Медіаторка')).toBe(0.97);
    expect(nickSim('Кузя2', 'Кузя')).toBeGreaterThanOrEqual(SUGGEST);
    expect(nickSim('KHARKIV', 'Банкір')).toBeLessThan(SUGGEST);
    expect(nickSim('!!!', 'Банкір')).toBe(0);
  });
});

describe('строки', () => {
  it('игроки imafia по числу игр; связи, предложения и похожие', () => {
    const c = ctx();
    const rows = linkRows(c);
    expect(rows.map((r) => [r.n, r.g, r.lg])).toEqual([
      ['KHARKIV', 2, '2026-11-01'],
      ['Білка VN', 2, '2026-11-03'],
      ['Нікого', 1, '2026-11-03'],
      ['Пані Лейла', 1, '2026-11-01'],
    ]);
    expect(linkRows(c)).toBe(rows);
    expect(linkRows(ctx())).not.toBe(rows);
    const [kh, bilka, none, leila] = rows as [(typeof rows)[0], (typeof rows)[0], (typeof rows)[0], (typeof rows)[0]];
    // связано автоматически — предложения нет
    expect(bilka.f).toMatchObject({ linked: [{ key: 'Білка', n: 'Білка', g: 5, m: 'nick' }], sug: null, m: 'nick' });
    expect(bilka.e).toMatchObject({ linked: [{ key: 'e:10', g: 40, m: 'nick' }], sug: null });
    expect(bilka.e.cands.map((c) => c.key)).toEqual(['e:10', 'e:12']);
    // нет связи — предложение похожего свободного ника; на статистику не влияет
    expect(kh.f).toMatchObject({ linked: [], sug: { key: 'Kharkiv', sc: 1.01 }, m: 'likely' });
    expect(kh.e).toMatchObject({ linked: [], sug: null, m: 'none' });
    expect(makeKey(ctx())(-3)).toBe('f:Kharkiv');
    // emotion ищется и по связанному нику fiim: «Пані Лейла» ↔ fiim «Лейла» ↔ emotion «Лейла»
    expect(leila.f.m).toBe('likely');
    expect(leila.e.sug).toMatchObject({ key: 'e:11', n: 'Лейла' });
    expect(none.f.sug).toBeNull();
    // игрок emotion без ника не предлагается и не попадает в список
    expect(srcApis(ctx()).e.alts.map((a) => a.key)).toEqual(['e:12', 'e:10', 'e:13', 'e:11']);
  });

  it('фильтры, поиск, плитки', () => {
    const rows = linkRows(ctx());
    const n = (nf: string, q = '') => linkFilter(rows, nf, q).map((r) => r.n);
    expect(n('all')).toHaveLength(4);
    expect(n('check')).toEqual(['KHARKIV', 'Пані Лейла']);
    expect(n('linked')).toEqual(['Білка VN']);
    expect(n('none')).toEqual(['KHARKIV', 'Нікого', 'Пані Лейла']);
    expect(n('all', 'лейла')).toEqual(['Пані Лейла']);
    expect(n('all', 'kharkiv')).toEqual(['KHARKIV']);
    expect(n('all', 'bilka')).toEqual([]);
    expect(linkKpis(rows)).toEqual({ all: 4, f: 2, e: 1, check: 2 });
  });
});

describe('правки', () => {
  const row = (c: NickCtx, u: number) => linkRows(c).find((r) => r.u === u)!;

  it('выбор вручную: прежняя связь снимается, совпавшая с автоматической — без правки', () => {
    const c = ctx();
    // Білка: emotion 10 (авто) → 12 вручную
    const ov = linkChoose(c, {}, row(c, 1), 'e', 'e:12');
    expect(ov).toEqual({ 'e:10': null, 'e:12': 1 });
    const c2 = ctx(ov, 1);
    expect(makeKey(c2)(-(E0 + 10))).toBe('e:10');
    expect(makeKey(c2)(-(E0 + 12))).toBe(1);
    expect(ownKeys(c2, ov, row(c2, 1), 'e').sort()).toEqual(['e:10', 'e:12']);
    // и обратно на автоматическую: правок не остаётся
    expect(linkChoose(c2, ov, row(c2, 1), 'e', 'e:10')).toEqual({});
    // никого
    expect(linkChoose(c, {}, row(c, 1), 'f', '')).toEqual({ Білка: null });
    // подтверждение предложения
    expect(linkChoose(c, {}, row(c, 3), 'f', 'Kharkiv')).toEqual({ Kharkiv: 3 });
    expect(ownKeys(c, { Kharkiv: 3, 'e:13': 4 }, row(c, 3), 'f')).toEqual(['Kharkiv']);
  });
});
