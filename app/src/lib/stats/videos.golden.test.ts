// Сверка vdStage/vdFin/fmtT с эталонами старого кода (app/src/test/golden/videos.json).
import { describe, expect, it } from 'vitest';
import { golden, hasGolden } from '../../test/golden';
import { fmtT, vdFin, vdStage, type Speech } from './videos';

describe.skipIf(!hasGolden('videos'))('видео = старые vdStage/vdFin/fmtT', () => {
  const cases = hasGolden('videos') ? golden<{ fn: string; note?: string }, [unknown, string][]>('videos') : [];

  it('кейсы есть для всех функций', () => {
    expect(new Set(cases.map((c) => c.input.fn))).toEqual(new Set(['vdStage', 'vdFin', 'fmtT']));
  });

  cases.forEach((c, i) => {
    it(`${i}: ${c.input.fn}${c.input.note ? ' (' + c.input.note + ')' : ''}`, () => {
      const out = c.output.map(([x]) => {
        if (c.input.fn === 'fmtT') return [x, fmtT(x as number)];
        if (c.input.fn === 'vdFin') return [x, vdFin(x as string | null)];
        // «alive undefined»: в эталоне речь из пяти полей [0,1,'x',вид,0]
        return [x, vdStage(c.input.note ? ([0, 1, 'x', x as string, 0] as unknown as Speech) : (x as Speech))];
      });
      expect(out).toEqual(c.output);
    });
  });
});
