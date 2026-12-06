// Сверка «Игр» с эталоном старого games() (app/src/test/golden/games.json): итог после нормализации и id карточек.
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, golden, hasGolden } from '../../test/golden';
import { makeKey, name } from '../players';
import { selectGames } from '../select';
import type { MyGame, PlayerKey, SrcFilter } from '../types';
import { gamePlayers, gamesList, glimFor, normGres, resultOptions } from './games';

type In = { src: SrcFilter; per: string; me: PlayerKey; gr?: string; gres?: string; gpl?: string; gall?: boolean };

describe.skipIf(!hasGolden('games'))('gamesList = games()', () => {
  const D = hasGolden('games') ? fixture() : null!;
  const cases = hasGolden('games') ? golden<In, { gres: string; ids: string[] }>('games') : [];
  it('кейсов достаточно', () => expect(cases.length).toBeGreaterThan(100));
  for (const c of cases) {
    const { src, per, me, ...rest } = c.input;
    it(`${src}/${per} ${me} ${JSON.stringify(rest)}`, () => {
      const sel = selectGames(D, makeKey(ctxOf(D)), { src, per }, me);
      const f = { gall: false, gr: '0', gres: '', gpl: '', ...rest };
      expect(normGres(f)).toBe(c.output.gres);
      expect(gamesList(sel, f).map((g) => g.id)).toEqual(c.output.ids);
    });
  }
});

describe.skipIf(!hasGolden('games'))('games: список игроков, итоги, glim', () => {
  const D = hasGolden('games') ? fixture() : null!;
  it('gamePlayers: без меня в моих играх, по алфавиту', () => {
    const sel = selectGames(D, makeKey(ctxOf(D)), { src: 'all', per: 'all' }, D.ME);
    const nm = (k: PlayerKey) => name(D, k);
    const mine = gamePlayers(sel, false, D.ME, nm);
    expect(mine).not.toContain(D.ME);
    expect(mine.map(nm)).toEqual([...mine.map(nm)].sort((a, b) => a.localeCompare(b)));
    expect(gamePlayers(sel, true, D.ME, nm)).toContain(D.ME);
  });
  it('resultOptions', () => {
    expect(resultOptions(true, '').map((o) => o[0])).toEqual(['', 'c', 'm']);
    expect(resultOptions(false, '').map((o) => o[0])).toEqual(['', 'w', 'l']);
    expect(resultOptions(false, '5').map((o) => o[0])).toEqual(['', 'w', 'l', 'ws', 'wo', 'ls', 'lo']);
  });
  it('glimFor: игра попадает в показанные', () => {
    const M = Array.from({ length: 100 }, (_, i) => ({ id: 'g' + i }) as MyGame);
    expect(glimFor(M, 'g99')).toBe(40);
    expect(glimFor(M, 'g60')).toBe(40);
    expect(glimFor(M, 'g59')).toBe(80);
    expect(glimFor(M, 'g0')).toBe(120);
  });
});
