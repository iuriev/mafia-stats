// Видео с играми: пары дублей, выбор игр игрока, игра для разбора, ссылки YouTube, перевод этапов.
import { describe, expect, it } from 'vitest';
import { ctxOf, fixture, hasGolden } from '../../test/golden';
import { AN_GAME, videoDb } from '../../test/videos';
import { makeKey } from '../players';
import { selectGames } from '../select';
import type { RawData, RawGame } from '../types';
import { analysisGame, dupPairs, findVideo, mafiaSlots, playerVideos, vdFin, vdStage, ytEmbed, ytUrl, type VideoDb } from './videos';

const g = (id: string, dup: string | 0 = 0): RawGame => [id, 'i', 'c', '1', '2026-01-01', 1, [], dup];

describe('dupPairs / findVideo', () => {
  const D = { G: [g('club-1'), ['f9', 'f', 'n', '9', '2026-01-01', 1, [], 'club-1'] as RawGame, g('club-2')] } as RawData;
  const db: VideoDb = { V: {}, G: { 'club-1': ['v', 1, 2, null, null, ''], f7: ['w', 1, 2, null, null, ''] } };
  it('пары в обе стороны, кэш на D', () => {
    const p = dupPairs(D);
    expect(p.get('f9')).toBe('club-1');
    expect(p.get('club-1')).toBe('f9');
    expect(dupPairs(D)).toBe(p);
  });
  it('видео игры или её дубля; id — под которым лежит в базе', () => {
    const p = dupPairs(D);
    expect(findVideo(db, p, 'club-1')).toEqual({ v: db.G['club-1'], id: 'club-1' });
    expect(findVideo(db, p, 'f9')).toEqual({ v: db.G['club-1'], id: 'club-1' });
    expect(findVideo(db, p, 'club-2')).toBeNull();
  });
});

describe('ссылки YouTube', () => {
  it('на 3 с раньше, не меньше 0', () => {
    expect(ytUrl('ab c', 100)).toBe('https://youtu.be/ab%20c?t=97');
    expect(ytUrl('x', 1)).toBe('https://youtu.be/x?t=0');
    expect(ytEmbed('x', 1234)).toBe('https://www.youtube-nocookie.com/embed/x?start=1231&autoplay=1&playsinline=1&rel=0');
  });
});

describe('перевод этапов через t', () => {
  it('t применяется к каждому куску', () => {
    const t = (k: string) => '[' + k + ']';
    expect(vdStage([1, 0, 0, 'last', '', 9, 'night'], t)).toBe('[при] 9 · [последнее слово] ([первый убитый])');
    expect(vdStage([1, 0, 0, 'split', '', 10], t)).toBe('[в 0] · [попил]');
    expect(vdFin('guess', t)).toBe('[в угадайке]');
  });
});

describe.skipIf(!hasGolden('videos'))('на фикстуре', () => {
  const D = hasGolden('videos') ? fixture() : null!;
  const ctx = hasGolden('videos') ? ctxOf(D) : null!;
  it('игры игрока с видео — новые сверху, речи только его слота', () => {
    const { M } = selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, 5686);
    const L = playerVideos(M, videoDb(D), dupPairs(D));
    expect(L.length).toBe(M.filter((x) => x.src === 'i').length);
    expect(L[0]!.g.date >= L.at(-1)!.g.date).toBe(true);
    const an = L.find((x) => x.g.id === AN_GAME)!;
    expect(an.g.mi).toBe(1);
    expect(an.sp.map((s) => s[1])).toEqual([1234, 2400]);
  });
  it('игра для разбора: все места, ключи игроков, доп, без фильтров', () => {
    const G = analysisGame(D, makeKey(ctx), AN_GAME)!;
    expect(G.seats).toHaveLength(10);
    expect(G.seats[1]!.k).toBe(5686);
    expect(G.seats[0]!.r).toBe(2);
    expect(mafiaSlots(G)).toBe('4, 8, 10');
    expect(analysisGame(D, makeKey(ctx), 'nope')).toBeNull();
  });
});
