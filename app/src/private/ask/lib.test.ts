// «Спросить»: данные для модели и системный текст — те же, что строил старый код (site/private.js),
// на фикстуре и синтетической базе видео. Старые askVideo/toolData/roster/SYS вырезаются из site/private.js и
// выполняются с теми же входными данными.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RE } from '../../lib/format';
import { makeKey, name } from '../../lib/players';
import { selectGames } from '../../lib/select';
import { dupPairs, findVideo } from '../../lib/stats/videos';
import type { PlayerKey, SrcFilter } from '../../lib/types';
import { ctxOf, fixture, hasGolden } from '../../test/golden';
import { AN_GAME, videoDb } from '../../test/videos';
import { askErrCode, askVideo, rosterLine, sysText, toolData, TOOLS, type VideoOf } from './lib';

const OLD = resolve(__dirname, '../../../../site/private.js');

function setup(src: SrcFilter = 'all', per = 'all', me: PlayerKey = 5686) {
  const D = fixture();
  const ctx = ctxOf(D);
  const { A, M } = selectGames(D, makeKey(ctx), { src, per }, me);
  const db = videoDb(D);
  const pair = dupPairs(D);
  const vOf: VideoOf = (id) => findVideo(db, pair, id)?.v ?? null;
  return { D, A, M, vOf, me };
}

/** Старый код: askVideo, toolData, roster и SYS из site/private.js с подставленными глобалами. */
function legacy(s: ReturnType<typeof setup>, o: { src: SrcFilter; period: string; uk: boolean }) {
  const js = readFileSync(OLD, 'utf8');
  const fn = (n: string) => js.match(new RegExp(`function ${n}\\([^)]*\\)\\{[\\s\\S]*?\\n(?=function |/\\*)`))![0];
  const rosterSrc = js.match(/const TD=toolData\(\);[\s\S]*?\.join\('; '\);/)![0];
  const sys = js.match(/const SYS=`([\s\S]*?)`;\n/)![1]!;
  const f = new Function(
    'data', 'name', 'RE', 'VD', 'vdGame', 'ME', 'S', 'LANG', 'document',
    `${fn('askVideo')}\n${fn('toolData')}\n${rosterSrc}\nconst SYS=\`${sys}\`;\nreturn {TD,SYS,roster};`,
  );
  return f(
    () => ({ A: s.A, M: s.M }),
    (k: PlayerKey) => name(s.D, k),
    RE,
    { st: 'ok' },
    s.vOf,
    s.me,
    { src: o.src },
    o.uk ? 'uk' : 'ru',
    { getElementById: () => ({ selectedOptions: [{ textContent: o.period }] }) },
  ) as { TD: unknown; SYS: string; roster: string };
}

describe.skipIf(!hasGolden('videos'))('данные для модели', () => {
  it('поля игры и места', () => {
    const { D, A, vOf } = setup();
    const TD = toolData(D, A, vOf);
    expect(TD).toHaveLength(A.length);
    const g = TD.find((x) => x.source === 'imafia' && !x.video)!;
    expect(Object.keys(g)).toEqual(['id', 'source', 'kind', 'date', 'winner', 'seats', 'video', 'speeches', 'outs']);
    expect(g.seats).toHaveLength(10);
    expect(Object.keys(g.seats[0]!)).toEqual(['seat', 'player', 'nick', 'role', 'team', 'extra', 'firstKilled', 'bestMove']);
    expect(TD.every((x) => x.seats.every((s) => (s.role === 'mafia' || s.role === 'don') === (s.team === 'black')))).toBe(true);
    expect(TD.some((x) => x.seats.some((s) => s.player.startsWith('f:')))).toBe(true);
  });

  it('речи и уходы по видео (alive → atTable = alive+1, why только у last)', () => {
    const { D, A, vOf } = setup();
    const g = A.find((x) => x.id === AN_GAME)!;
    const v = askVideo(D, g, vOf(AN_GAME));
    expect(v.video).toBe('https://youtu.be/vidA?t=900');
    expect(v.speeches).toHaveLength(3);
    expect(v.speeches![0]).toMatchObject({ seat: 2, player: '5686', nick: 'KHARKIV', kind: 'day', alive: 10, why: null, url: 'https://youtu.be/vidA?t=1234' });
    expect(v.outs).toEqual([
      { order: 1, seat: 2, player: '5686', nick: 'KHARKIV', role: v.speeches![0]!.role, how: 'vote', atTable: 8, url: 'https://youtu.be/vidA?t=2400' },
    ]);
    // видео без речей — как без видео
    expect(askVideo(D, g, ['vidA', 1, 2, [], null, ''])).toEqual({ video: null, speeches: null, outs: null });
  });

  it('инструмент run_analysis', () => {
    expect(TOOLS.map((x) => x.name)).toEqual(['run_analysis']);
    expect(TOOLS[0]!.input_schema.required).toEqual(['code']);
  });

  it('коды ошибок /api/ask', () => {
    expect(askErrCode(503, 'no_key')).toBe('no_key');
    expect(askErrCode(429, 'x')).toBe('rate_limited');
    expect(askErrCode(401, 'unauthorized')).toBe('not_granted');
    expect(askErrCode(502, 'anthropic 500')).toBe('');
  });

  const cases: [SrcFilter, string, string, boolean, PlayerKey][] = [
    ['all', 'all', 'За всё время', false, 5686],
    ['i', '2026', '2026', true, 5686],
    ['f', 'd365', 'Останні 12 місяців', true, 5686],
  ];
  it.skipIf(!existsSync(OLD)).each(cases)('совпадает со старым кодом: src=%s per=%s', (src, per, period, uk, me) => {
    const s = setup(src, per, me);
    const old = legacy(s, { src, period, uk });
    const TD = toolData(s.D, s.A, s.vOf);
    expect(JSON.parse(JSON.stringify(TD))).toEqual(JSON.parse(JSON.stringify(old.TD)));
    expect(rosterLine(s.D, s.A)).toBe(old.roster);
    expect(sysText({ D: s.D, me, src, period, uk, A: s.A, TD })).toBe(old.SYS);
  });

  it('системный текст: игрок, период, язык, число игр с видео', () => {
    const s = setup();
    const TD = toolData(s.D, s.A, s.vOf);
    const ru = sysText({ D: s.D, me: 5686, src: 'all', period: 'За всё время', uk: false, A: s.A, TD });
    expect(ru).toContain('от лица игрока KHARKIV (его id "5686")');
    expect(ru).toContain('источник = оба (дубли убраны), период = За всё время. Всего ' + TD.length + ' игр.');
    expect(ru).toContain('Отвечай по-русски');
    expect(ru).toContain(`Часть игр (${TD.filter((g) => g.outs).length} из ${TD.length})`);
    expect(ru).toMatch(/Игроки \(id=ник \(игр\)\): \d+=.+; 5686=KHARKIV \(\d+\);/);
    const uk = sysText({ D: s.D, me: 5686, src: 'i', period: 'Останні 3 місяці', uk: true, A: s.A, TD });
    expect(uk).toContain('источник = только imafia, период = Останні 3 місяці.');
    expect(uk).toContain('Отвечай по-украински');
  });
});
