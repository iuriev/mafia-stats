// «Рассадка»: полосы, таблица место × роль и «где садиться» как в эталоне; игрок только с fiim; «Укр».
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { code } from '../../lib/players';
import { bestIdx, type RankRow, type SeatRow } from '../../lib/stats/seats';
import type { PlayerKey } from '../../lib/types';
import { resetApp, stubFetch } from '../../test/app';
import { fixture, golden, hasGolden } from '../../test/golden';

afterEach(() => vi.unstubAllGlobals());

type Out = { r: SeatRow[]; rank: { AV: number; R: RankRow[] } | null };
const gold = (me: PlayerKey) =>
  golden<{ src: string; per: string; me: PlayerKey }, Out>('seats').find((c) => c.input.src === 'all' && c.input.per === 'all' && c.input.me === me)!.output;
const pan = (title: string) => screen.getByText(title, { selector: 'h2' }).closest('.pan')!;
const vals = (title: string) => [...pan(title).querySelectorAll('.bar .v')].map((e) => e.textContent);

async function check(me: PlayerKey) {
  const g = gold(me);
  expect(vals('Мой процент побед по месту')).toEqual(g.r.map((x) => (x.n ? `${Math.round((x.w * 100) / x.n)}% · ${x.w}/${x.n}` : '—')));
  expect(vals('Сколько раз я сидел на месте')).toEqual(g.r.map((x) => `${x.n} · ч ${x.b} · ш ${x.sh}`));
  expect(vals('Меня убили первым, по месту')).toEqual(g.r.map((x) => `${x.k} из ${x.n}`));
  // лучшие места по проценту побед подсвечены
  const best = [...pan('Мой процент побед по месту').querySelectorAll('.bar')].flatMap((e, i) => (e.hasAttribute('data-best') ? [i] : []));
  expect(best).toEqual([...bestIdx(g.r)].sort((a, b) => a - b));
  const rows = pan('Мой процент побед по месту и роли').querySelectorAll('tbody tr');
  expect(rows).toHaveLength(10);
  expect([...rows].map((tr) => (tr as HTMLTableRowElement).cells[1]!.textContent)).toEqual(
    g.r.map((x) => (x.n ? `${Math.round((x.w * 100) / x.n)}% ${x.w}/${x.n}` : '—')),
  );
  const sr = [...pan('На каком месте мне лучше играть').querySelectorAll('[data-seat]')];
  const sorted = [...g.rank!.R].sort((a, b) => b.p - a.p);
  expect(sr.map((e) => e.firstElementChild!.textContent)).toEqual(sorted.map((r) => `Место ${r.s}`));
  expect(pan('На каком месте мне лучше играть')).toHaveTextContent(`Мой средний процент побед — ${Math.round(g.rank!.AV * 100)}%`);
}

describe.skipIf(!hasGolden('seats'))('рассадка', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('владелец: цифры как в эталоне', async () => {
    history.replaceState(null, '', '/#seats-p5686');
    render(<App />);
    await screen.findByText('На каком месте мне лучше играть', { selector: 'h2' });
    await check(5686);
    // место 6 у владельца заметно лучше среднего
    expect(pan('На каком месте мне лучше играть')).toHaveTextContent(/Лучше садиться: 6 \(68%, 19 игр\)/);
  });

  it('игрок только с fiim', async () => {
    const k = golden<{ me: PlayerKey }>('seats').find((c) => typeof c.input.me === 'string')!.input.me;
    history.replaceState(null, '', '/#seats-' + code(fixture(), k));
    render(<App />);
    await screen.findByText('На каком месте мне лучше играть', { selector: 'h2' });
    await check(k);
  });

  it('украинский', async () => {
    history.replaceState(null, '', '/#seats-p5686');
    render(<App />);
    await screen.findByText('На каком месте мне лучше играть', { selector: 'h2' });
    await act(() => setLang('uk'));
    expect(screen.getByText('На якому місці мені краще грати', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getAllByText('Місце 1').length).toBeGreaterThan(0);
    expect(screen.getByText('Я в місті')).toBeInTheDocument();
    await act(() => setLang('ru'));
  });
});
