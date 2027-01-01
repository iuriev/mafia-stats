import { describe, expect, it } from 'vitest';
import { buildHash, cmpArg, cmpCodes, isPriv, navTab, parseHash, resolveTab, tabForPlayerSwitch, TITLES, TABS } from './route';

describe('parseHash', () => {
  it.each([
    ['', { tab: '', arg: '', code: '' }],
    ['#', { tab: '', arg: '', code: '' }],
    ['#overview', { tab: 'overview', arg: '', code: '' }],
    ['#overview-p5686', { tab: 'overview', arg: '', code: 'p5686' }],
    ['first-night-p5', { tab: 'first-night', arg: '', code: 'p5' }],
    ['#first-night-f12', { tab: 'first-night', arg: '', code: 'f12' }],
    ['#compare.p123-p5686', { tab: 'compare', arg: 'p123', code: 'p5686' }],
    ['#compare.f7-f3', { tab: 'compare', arg: 'f7', code: 'f3' }],
    ['#compare.p1.f7-p5686', { tab: 'compare', arg: 'p1.f7', code: 'p5686' }],
    ['#analysis.club-12-f3', { tab: 'analysis', arg: 'club-12', code: 'f3' }],
    ['#analysis.f219932-p5686', { tab: 'analysis', arg: 'f219932', code: 'p5686' }],
    ['#analysis.club-12', { tab: 'analysis', arg: 'club-12', code: '' }],
    ['#games-p5686', { tab: 'games', arg: '', code: 'p5686' }],
    ['#Мусор!', { tab: '', arg: '', code: '' }],
  ])('%s', (h, want) => expect(parseHash(h)).toEqual(want));
});

describe('buildHash', () => {
  it('собирает и разбирается обратно', () => {
    for (const [t, a, c] of [
      ['compare', 'p123', 'p5686'],
      ['analysis', 'club-12', 'f3'],
      ['overview', '', 'p1'],
      ['first-night', '', 'f0'],
    ] as const) {
      const h = buildHash(t, a, c);
      expect(parseHash(h)).toEqual({ tab: t, arg: a, code: c });
    }
    expect(buildHash('compare', 'p1', 'p2')).toBe('compare.p1-p2');
    expect(buildHash('overview', '', 'p2')).toBe('overview-p2');
  });
});

describe('resolveTab', () => {
  const pub = { owner: false, mobile: false };
  it('неизвестная и пустая вкладка → overview, аргумент сбрасывается', () => {
    expect(resolveTab(parseHash('#nope.x-p1'), pub)).toEqual({ tab: 'overview', arg: '' });
    expect(resolveTab(parseHash(''), pub)).toEqual({ tab: 'overview', arg: '' });
  });
  it('настройки только на мобильном', () => {
    expect(resolveTab(parseHash('#settings-p1'), pub).tab).toBe('overview');
    expect(resolveTab(parseHash('#settings-p1'), { owner: false, mobile: true }).tab).toBe('settings');
  });
  it('приватные вкладки без владельца → overview', () => {
    for (const t of ['year', 'forecast', 'ask', 'nicks']) {
      expect(resolveTab(parseHash(`#${t}.x-p1`), pub)).toEqual({ tab: 'overview', arg: '' });
      expect(resolveTab(parseHash(`#${t}.x-p1`), { owner: true, mobile: false })).toEqual({ tab: t, arg: 'x' });
    }
  });
  it('старые ссылки сравнения и разбора сохраняют аргумент', () => {
    expect(resolveTab(parseHash('#compare.p123-p5686'), pub)).toEqual({ tab: 'compare', arg: 'p123' });
    expect(resolveTab(parseHash('#analysis.club-12-f3'), { owner: true, mobile: true })).toEqual({ tab: 'analysis', arg: 'club-12' });
  });
  it('видео и разбор игры — публичные (посетителю без входа)', () => {
    expect(resolveTab(parseHash('#videos-p5686'), pub)).toEqual({ tab: 'videos', arg: '' });
    expect(resolveTab(parseHash('#analysis.club-194-p5686'), pub)).toEqual({ tab: 'analysis', arg: 'club-194' });
    expect(resolveTab(parseHash('#analysis.f219932-p5686'), { owner: false, mobile: true })).toEqual({ tab: 'analysis', arg: 'f219932' });
    expect(isPriv('videos')).toBe(false);
    expect(isPriv('analysis')).toBe(false);
  });
});

describe('прочее', () => {
  it('у каждой вкладки есть заголовок', () => {
    for (const t of TABS) expect(TITLES[t as keyof typeof TITLES]).toBeTruthy();
  });
  it('isPriv / navTab', () => {
    expect(isPriv('nicks')).toBe(true);
    expect(isPriv('club')).toBe(false);
    expect(navTab('analysis')).toBe('videos');
    expect(navTab('club')).toBe('club');
  });
  it('смена игрока: разбор → видео, аргумент только у сравнения', () => {
    expect(tabForPlayerSwitch(parseHash('#analysis.club-1-p1'))).toEqual({ tab: 'videos', arg: '' });
    expect(tabForPlayerSwitch(parseHash('#compare.p9-p1'))).toEqual({ tab: 'compare', arg: 'p9' });
    expect(tabForPlayerSwitch(parseHash('#games.x-p1'))).toEqual({ tab: 'games', arg: '' });
    expect(tabForPlayerSwitch(parseHash(''))).toEqual({ tab: 'overview', arg: '' });
  });
});

describe('аргумент «Сравнения»', () => {
  it('cmpCodes: старый вид — только правый, новый — оба', () => {
    expect(cmpCodes('')).toEqual({ a: '', b: '' });
    expect(cmpCodes('p123')).toEqual({ a: '', b: 'p123' });
    expect(cmpCodes('p1.f7')).toEqual({ a: 'p1', b: 'f7' });
  });
  it('cmpArg: слева игрок сайта — короткий вид, иначе пара; обратно разбирается', () => {
    expect(cmpArg('p5686', 'p1', 'p5686')).toBe('p1');
    expect(cmpArg('', 'p1', 'p5686')).toBe('p1');
    expect(cmpArg('p2', 'p1', 'p5686')).toBe('p2.p1');
    const h = buildHash('compare', cmpArg('f3', 'p1', 'p5686'), 'p5686');
    expect(h).toBe('compare.f3.p1-p5686');
    expect(cmpCodes(parseHash(h).arg)).toEqual({ a: 'f3', b: 'p1' });
  });
  it('смена игрока сайта сохраняет пару', () => {
    expect(tabForPlayerSwitch(parseHash('#compare.p2.p9-p1'))).toEqual({ tab: 'compare', arg: 'p2.p9' });
  });
});
