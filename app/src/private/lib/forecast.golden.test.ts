// Сверка прогноза с эталонами старого кода (app/src/test/golden/forecast.json): fcSim — точно, с тем же сидом.
import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import type { PlayerKey, RawData, SrcFilter } from '../../lib/types';
import { approx, ctxOf, fixture, golden, hasGolden, plain } from '../../test/golden';
import { factSegs, fcFacts, fcLines, fcLineup, fcModel, fcSim, fcStats, fcTips, type Fact } from './forecast';

type In = { fn: string; src?: SrcFilter; per?: string; keys?: (PlayerKey | null)[]; G?: number; me?: PlayerKey };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Русская разметка факта как в старом коде: имена — esc(), жирные — в <b>. */
export function factHtml(D: RawData, f: Fact): string {
  const t = i18n.getFixedT('ru');
  return factSegs(f, t)
    .map((s) => (typeof s === 'string' ? s : s.b ? `<b>${esc(name(D, s.k))}</b>` : esc(name(D, s.k))))
    .join('');
}

describe.skipIf(!hasGolden('forecast'))('прогноз = старые fc*', () => {
  const cases = hasGolden('forecast') ? golden<In, unknown>('forecast') : [];
  const D = hasGolden('forecast') ? fixture() : null!;
  const ctx = hasGolden('forecast') ? ctxOf(D) : null!;
  const sel = (src: SrcFilter = 'all', per = 'all', me: PlayerKey = D.ME) => selectGames(D, makeKey(ctx), { src, per }, me);

  it('кейсы есть для всех функций', () => {
    expect(new Set(cases.map((c) => c.input.fn))).toEqual(new Set(['fcLines', 'fcStats', 'fcModel', 'fcSim', 'fcFacts', 'fcLineup', 'fcTips']));
  });

  cases.forEach((c, i) => {
    const { fn, src, per, keys, G, me } = c.input;
    it(`${i}: ${fn} ${src ?? ''}/${per ?? ''} ${keys ? keys.length + ' игроков' : ''} ${G ?? ''} ${me ?? ''}`, () => {
      const out = c.output as never;
      if (fn === 'fcLines') {
        for (const [t, r] of out as [string | null, string[]][]) expect(fcLines(t)).toEqual(r);
        return;
      }
      const { A, M } = sel(src, per, me ?? D.ME);
      const st = fcStats(A);
      if (fn === 'fcStats') {
        const o = out as { P: [PlayerKey, unknown][] };
        expect(plain({ C: st.C, red: st.red, players: st.P.size, P: o.P.map(([k]) => [k, st.P.get(k) ?? null]) })).toEqual(out);
      } else if (fn === 'fcModel') {
        expect(approx(plain((out as [PlayerKey | null, unknown][]).map(([k]) => [k, fcModel(st, k)])))).toEqual(approx(out));
      } else if (fn === 'fcSim') {
        expect(plain(fcSim(st, keys!, G!))).toEqual(out);
      } else if (fn === 'fcFacts') {
        const fx = fcFacts(A, keys!);
        if (typeof out === 'string') return expect(fx).toBeNull();
        const o = out as { F: { k: PlayerKey; type: string; cls: string; score: number; html: string }[]; order: number[] };
        expect(fx!.F.map((f) => ({ k: f.k, type: f.type, cls: f.cls, score: f.score, html: factHtml(D, f) }))).toEqual(o.F);
        expect(fx!.out.map((f) => fx!.F.indexOf(f))).toEqual(o.order);
      } else if (fn === 'fcLineup') {
        const lu = fcLineup(A, keys!);
        if (out === '') return expect(lu).toBeNull();
        if (typeof out === 'string') {
          // старый код вернул разметку «Такой компанией ещё не играли» — сверяем уровни
          const lv = [...(out as string).matchAll(/<b>(\d+)<\/b> ≥(\d+)/g)].map((m) => [+m[2]!, +m[1]!]);
          expect(lu!.GG).toEqual([]);
          return expect(lu!.lv).toEqual(lv);
        }
        expect(plain({ L: lu!.L, NL: lu!.NL, lv: lu!.lv, GG: lu!.GG.map((g) => g.id), red: lu!.red, cr: lu!.cr, rows: lu!.rows })).toEqual(out);
      } else if (fn === 'fcTips') {
        const tp = fcTips(A, M, keys!, me!);
        if (out === '') return expect(tp).toBeNull();
        expect(plain(tp)).toEqual(out);
      }
    });
  });

  it('статистика кэшируется на выборку', () => {
    const { A } = sel();
    expect(fcStats(A)).toBe(fcStats(A));
  });
});
