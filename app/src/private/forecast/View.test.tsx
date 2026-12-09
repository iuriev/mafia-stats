// «Подготовка к игре»: вставленный список (опечатки, новичок) → таблица прогноза с цифрами эталона fcSim,
// состав за столом, факты, советы; поповер выбора игрока меняет S.fpick; «Очистить»; украинский.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { makeKey } from '../../lib/players';
import { selectGames } from '../../lib/select';
import type { PlayerKey } from '../../lib/types';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { ctxOf, fixture, golden, hasGolden } from '../../test/golden';
import { fcFacts, fcJubilees, fcLineup, localToday, type SimRow } from '../lib/forecast';

afterEach(() => vi.unstubAllGlobals());

// Состав эталона fcSim (7 игроков + новичок, 6 игр): опечатки «Cappucino», «Ерих», «Легенда 8», нумерация и маркеры.
const LIST = '1. KHARKIV\n2) Cappucino\n- Кайфова\n4. Легенда 8\nЕкстазі, Наомі; Ерих\n8. Новичок Петя';
const KEYS: (PlayerKey | null)[] = [5686, 2554, 5670, 5673, 5679, 5688, 4293, null];

const open = async (fq = LIST, fgn = 6, hash = 'forecast-p5686') => {
  await resetApp({ owner: true, hash });
  useSettings.getState().set({ fq, fgn });
  stubFetch();
  render(<App />);
  await screen.findByText('Кто сегодня играет', { selector: 'h2' });
};
/** Прогноз считается асинхронно (Web Worker; в jsdom его нет — запасной путь в основном потоке). */
const result = async () => {
  await screen.findByText('Прогноз: кто какое место займёт', { selector: 'h2' });
  await waitFor(() => expect(document.querySelector('[data-busy]')).toBeNull());
};

describe.skipIf(!hasGolden('forecast'))('подготовка к игре', () => {
  beforeEach(() => vi.useRealTimers());

  it('список → «Кого я узнал», прогноз как в эталоне fcSim', async () => {
    await open();
    await result();
    const rows = [...document.querySelectorAll('[data-fpb]')];
    expect(rows).toHaveLength(8);
    expect(rows[1]).toHaveTextContent('Cappuccino');
    expect(rows[6]).toHaveTextContent('Еріх');
    expect(rows[7]).toHaveTextContent('— новичок / нет в базе');
    expect(screen.getByText('· 7 из 8')).toBeInTheDocument();
    expect([...document.querySelectorAll('[data-fst]')].map((e) => e.textContent)).toEqual([
      'узнал',
      'узнал',
      'узнал',
      'узнал',
      'узнал',
      'узнал',
      'узнал',
      'не нашёл',
    ]);

    const sim = golden<{ fn: string; keys: unknown[]; G: number }, SimRow[]>('forecast').find((c) => c.input.fn === 'fcSim' && c.input.G === 6)!;
    expect(sim.input.keys).toEqual(KEYS);
    const exp = [...sim.output].sort((a, b) => b.mean - a.mean);
    const tr = [...document.querySelectorAll('#fcres tbody tr')];
    expect(tr).toHaveLength(8);
    tr.forEach((r, i) => {
      const e = exp[i]!;
      const td = r.querySelectorAll('td');
      expect(td[2]!.querySelector('b')!.textContent).toBe(e.mean.toFixed(1));
      expect(td[2]).toHaveTextContent(`обычно ${e.p10.toFixed(1)}–${e.p90.toFixed(1)}`);
      expect(td[3]!.textContent).toBe(Math.round(e.p1 * 100) + '%');
      expect(td[4]!.textContent).toBe(Math.round(e.top3 * 100) + '%');
      expect(td[5]!.querySelectorAll('i')).toHaveLength(8);
    });
    expect(tr[0]).toHaveTextContent('Cappuccino');
    expect(tr.find((r) => r.textContent!.includes('Новичок Петя'))).toHaveTextContent('нет в базе — считаю как среднего игрока');
    expect(tr.at(-1)).toHaveAttribute('data-me');
    const sum = document.querySelector('#fcres .summary')!;
    expect(sum).toHaveTextContent(`Фаворит — Cappuccino: в среднем ≈${exp[0]!.mean.toFixed(1)} балла за 6 игр`);
    expect(sum).toHaveTextContent('Ты по прогнозу на 8-м месте');
    expect(sum).toHaveTextContent('Игроков меньше 10');
  });

  it('состав за столом, факты и советы', async () => {
    await open();
    await result();
    const D = fixture(),
      ctx = ctxOf(D);
    const { A } = selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME);
    const keys = KEYS.filter((k): k is PlayerKey => k != null);
    const lu = fcLineup(A, keys)!;
    const line = screen.getByText('Этот состав за одним столом', { selector: 'h2' }).closest('.pan')!;
    expect(line.querySelector('[aria-current="true"]')).toHaveTextContent(String(lu.NL));
    expect(line.querySelectorAll('tbody tr')).toHaveLength(lu.rows.length);
    const r0 = lu.rows[0]!;
    expect(line.querySelector('tbody tr td:nth-child(3)')).toHaveTextContent(`${Math.round((r0.w / r0.n) * 100)}% ${r0.w}/${r0.n}`);
    // «Кто был в этих играх»: вечера (до 6, дальше «Показать все»), у каждого — кого не было
    const evs = within(line as HTMLElement).getByText('Кто был в этих играх').parentElement!;
    expect(within(evs).getAllByRole('listitem')).toHaveLength(Math.min(6, lu.ev.length));
    expect(within(evs).getAllByRole('listitem')[0]).toHaveTextContent(lu.ev[0]!.date.split('-').reverse().join('.'));
    if (lu.ev.length > 6) {
      await userEvent.click(within(evs).getByRole('button', { name: `Показать все (${lu.ev.length})` }));
      expect(within(evs).getAllByRole('listitem')).toHaveLength(lu.ev.length);
      await userEvent.click(within(evs).getByRole('button', { name: 'Свернуть' }));
    }

    const fx = fcFacts(A, keys)!;
    const facts = document.querySelector('#fcfacts')!;
    expect(facts).toHaveTextContent(`Нашёл ${fx.F.length} необычных закономерностей`);
    const list = facts.querySelector<HTMLElement>('[data-facts]')!;
    expect(within(list).getAllByRole('listitem')).toHaveLength(Math.min(12, fx.out.length));
    expect(within(list).getAllByRole('listitem')[0]!.firstElementChild!.textContent).toBe(fx.out[0]!.type);
    expect(list.querySelector('li p b')).toBeTruthy();
    if (fx.out.length > 12) {
      await userEvent.click(screen.getByRole('button', { name: `Показать все (${fx.out.length})` }));
      expect(within(list).getAllByRole('listitem')).toHaveLength(fx.out.length);
      expect(useSettings.getState().S.fall).toBe(true);
    }

    const tips = document.querySelector('#fctips')!;
    expect(within(tips as HTMLElement).getByText('Советы на вечер: KHARKIV', { selector: 'h2' })).toBeInTheDocument();
    expect(tips.querySelectorAll('[data-tip]')).toHaveLength(5);
    expect(tips.querySelectorAll('[data-tip] ol li').length).toBeGreaterThanOrEqual(10);
  });

  it('юбилеи — сверху, метка «Юбилей», по фильтрам страницы; «Укр»', async () => {
    // фильтры «только imafia» и «2026» — юбилеи всё равно по всем играм клуба
    await resetApp({ owner: true, hash: 'forecast-p5686' });
    useSettings.getState().set({ fq: LIST, fgn: 6, src: 'all', per: 'all' });
    stubFetch();
    render(<App />);
    await result();
    const D = fixture(),
      ctx = ctxOf(D);
    const { A } = selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME);
    const jb = fcJubilees(A, KEYS, { G: 6, P: 8, today: localToday() });
    // в фикстуре у Еріх 199 игр (последняя игра фикстуры — 2026-12-04, раньше сегодняшней даты)
    expect(jb.map((f) => [f.k, f.kind, f.m])).toEqual([[4293, 'g1', 200]]);
    const facts = document.querySelector<HTMLElement>('#fcfacts')!;
    const items = within(facts).getAllByRole('listitem');
    expect(items[0]).toHaveAttribute('data-fact', 'jb');
    expect(items[0]).toHaveAttribute('data-big');
    expect(items[0]!.firstElementChild).toHaveTextContent('Юбилей');
    expect(items[0]).toHaveTextContent('Первая же сегодняшняя игра Еріх станет 200-й в клубе.');
    expect(items[0]!.querySelector('b')).toHaveTextContent('Еріх');
    expect(facts).toHaveTextContent('Сегодня 1 юбилей.');
    expect(facts.querySelectorAll('[data-fact="jb"]')).toHaveLength(1);

    await act(() => setLang('uk'));
    expect(items[0]!.firstElementChild).toHaveTextContent('Ювілей');
    expect(items[0]).toHaveTextContent('Перша ж сьогоднішня гра Еріх стане 200-ю в клубі.');
    expect(facts).toHaveTextContent('Сьогодні 1 ювілей.');

    // другой период — юбилеи считаются по той же выборке, что и всё на странице
    await act(() => setLang('ru'));
    const { A: A2 } = selectGames(D, makeKey(ctx), { src: 'i', per: '2026' }, D.ME);
    const jb2 = fcJubilees(A2, KEYS, { G: 6, P: 8, today: localToday() });
    expect(jb2.map((f) => f.m)).not.toEqual([200]);
    act(() => useSettings.getState().set({ src: 'i', per: '2026' }));
    await result();
    await waitFor(() => expect(facts.querySelectorAll('[data-fact="jb"]')).toHaveLength(jb2.length));
    expect(facts).not.toHaveTextContent('станет 200-й в клубе');
  });

  it('«Скрыть» убирает карточку (и юбилей), счётчик — по видимым; после перезагрузки все снова на месте', async () => {
    const user = userEvent.setup();
    await open();
    await result();
    const D = fixture(),
      ctx = ctxOf(D);
    const { A } = selectGames(D, makeKey(ctx), { src: 'all', per: 'all' }, D.ME);
    const fx = fcFacts(
      A,
      KEYS.filter((k): k is PlayerKey => k != null),
    )!;
    const facts = document.querySelector<HTMLElement>('#fcfacts')!;
    const list = facts.querySelector<HTMLElement>('[data-facts]')!;
    const first = within(list).getAllByRole('listitem')[0]!;
    const txt = first.querySelector('p')!.textContent!;
    await user.click(within(first).getByRole('button', { name: 'Скрыть' }));
    expect(within(list).queryByText((_, el) => el?.tagName === 'P' && el.textContent === txt)).toBeNull();
    expect(within(list).getAllByRole('listitem')).toHaveLength(Math.min(12, fx.out.length - 1));
    expect(facts).toHaveTextContent(`Нашёл ${fx.F.length - 1} необычных закономерностей`);
    if (fx.out.length - 1 > 12) expect(within(facts).getByRole('button', { name: `Показать все (${fx.out.length - 1})` })).toBeInTheDocument();
    else expect(within(facts).queryByRole('button', { name: /^Показать все/ })).toBeNull();
    // юбилей тоже скрывается, вместе с его строкой
    const jbl = facts.querySelector<HTMLElement>('[data-jubilees]')!;
    await user.click(within(jbl).getByRole('button', { name: 'Скрыть' }));
    expect(facts.querySelector('[data-jubilees]')).toBeNull();
    expect(facts).not.toHaveTextContent('юбилей');
    // скрыть всё — раздел пропадает, а не пишет «Ничего аномального»
    const more = within(facts).queryByRole('button', { name: /^Показать все/ });
    if (more) await user.click(more);
    for (const b of within(document.querySelector<HTMLElement>('[data-facts]')!).getAllByRole('button', { name: 'Скрыть' })) await user.click(b);
    expect(document.querySelector('#fcfacts')).toBeNull();
    // «перезагрузка» — новый монтаж: ничего не сохранено
    cleanup();
    await open();
    await result();
    expect(within(document.querySelector<HTMLElement>('[data-facts]')!).getAllByRole('listitem')).toHaveLength(Math.min(12, fx.out.length));
    expect(document.querySelector('#fcfacts')).toHaveTextContent('Сегодня 1 юбилей.');
  });

  it('один известный игрок + новичок: закономерностей нет, юбилей всё равно виден', async () => {
    await open('Ерих\nНовичок Петя', 4);
    await result();
    const facts = document.querySelector<HTMLElement>('#fcfacts')!;
    expect(within(facts).getAllByRole('listitem')).toHaveLength(1);
    expect(facts).toHaveTextContent('Первая же сегодняшняя игра Еріх станет 200-й в клубе.');
    expect(facts).not.toHaveTextContent('Нашёл');
    expect(facts).not.toHaveTextContent('Ничего аномального');
  });

  it('12 игроков (больше стола): цифры как в эталоне; «ты» в прогнозе — владелец, советы — выбранному', async () => {
    const L12 = 'KHARKIV\nCappucino\nКайфова\nЛегенда 8\nЕкстазі\nНаомі\nЕрих\nNotsure\nБілка VN\nKOBRA\nШило\nНовичок Петя';
    await open(L12, 4, 'forecast-p2554');
    await result();
    const sim = golden<{ fn: string; keys: unknown[]; G: number }, SimRow[]>('forecast').find((c) => c.input.fn === 'fcSim' && c.input.keys.length === 12)!;
    expect(sim.input.G).toBe(4);
    const exp = [...sim.output].sort((a, b) => b.mean - a.mean);
    const tr = [...document.querySelectorAll('#fcres tbody tr')];
    expect(tr).toHaveLength(12);
    tr.forEach((r, i) => {
      expect(r.querySelectorAll('td')[2]!.querySelector('b')!.textContent).toBe(exp[i]!.mean.toFixed(1));
      expect(r.querySelectorAll('td')[3]!.textContent).toBe(Math.round(exp[i]!.p1 * 100) + '%');
    });
    const meIdx = exp.findIndex((e) => e.k === 5686);
    expect(tr[meIdx]).toHaveAttribute('data-me');
    expect(tr[meIdx]).toHaveTextContent('KHARKIV');
    const sum = document.querySelector('#fcres .summary')!;
    expect(sum).toHaveTextContent(`Ты по прогнозу на ${meIdx + 1}-м месте`);
    expect(sum).toHaveTextContent('Игроков 12 — больше одного стола');
    expect(sum).toHaveTextContent('≈3.3 игр на человека');
    expect(screen.getByText('Советы на вечер: Cappuccino', { selector: 'h2' })).toBeInTheDocument();
  });

  it('поповер выбора: новичок → игрок, S.fpick; «Очистить»', async () => {
    await open();
    const btn = document.querySelector<HTMLElement>('[data-fpb="Новичок Петя"]')!;
    await userEvent.click(btn);
    const pop = await waitFor(() => screen.getByRole('dialog'));
    expect(within(pop).getByText('Похожие')).toBeInTheDocument();
    expect(within(pop).getByText('Все игроки')).toBeInTheDocument();
    await userEvent.type(within(pop).getByRole('searchbox'), 'шило');
    const opts = within(pop).getAllByRole('option');
    expect(opts[1]).toHaveTextContent('Шило');
    expect(opts[1]).toHaveClass('act');
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useSettings.getState().S.fpick['Новичок Петя']).toMatch(/^f\d+$/);
    expect(document.querySelector('[data-fpb="Новичок Петя"]')).toHaveTextContent('Шило');
    expect(screen.getByText('· 8 из 8')).toBeInTheDocument();

    // снова открыть и выбрать «новичок»; Esc закрывает
    await userEvent.click(document.querySelector<HTMLElement>('[data-fpb="KHARKIV"]')!);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(document.querySelector<HTMLElement>('[data-fpb="KHARKIV"]')!);
    await userEvent.click(within(screen.getByRole('dialog')).getAllByRole('option')[0]!);
    expect(useSettings.getState().S.fpick.KHARKIV).toBe('none');
    expect(document.querySelectorAll('[data-fst]')[0]).toHaveTextContent('новичок');

    await userEvent.click(screen.getByRole('button', { name: 'Очистить' }));
    expect(useSettings.getState().S).toMatchObject({ fq: '', fpick: {} });
    expect(screen.getByText('Здесь появятся игроки из списка с найденными профилями.')).toBeInTheDocument();
    expect(document.querySelector('#fcres')).toBeNull();
  });

  it('поповер закрывается при смене адреса (hashchange), но не при канонизации', async () => {
    await open();
    await userEvent.click(document.querySelector<HTMLElement>('[data-fpb="KHARKIV"]')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeNull());
    act(() => history.replaceState(null, '', '#forecast-p5686'));
    expect(screen.queryByRole('dialog')).not.toBeNull();
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ввод не пересчитывает прогноз до «Составить прогноз»', async () => {
    await open('KHARKIV');
    expect(document.querySelector('#fcres')).toBeNull();
    const ta = document.querySelector<HTMLTextAreaElement>('#fq')!;
    await userEvent.type(ta, '{Enter}Cappuccino');
    expect(useSettings.getState().S.fq).toBe('KHARKIV\nCappuccino');
    expect(document.querySelector('#fcres')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Составить прогноз' }));
    await result();
    expect(document.querySelectorAll('#fcres tbody tr')).toHaveLength(2);
  });

  it('украинский', async () => {
    await open();
    await result();
    await act(() => setLang('uk'));
    expect(screen.getByText('Хто сьогодні грає', { selector: 'h2' })).toBeInTheDocument();
    expect(document.querySelector('#fcres .summary')).toHaveTextContent('Фаворит — Cappuccino: у середньому ≈');
    expect(document.querySelector('#fcres .summary')).toHaveTextContent('за 6 ігор');
    expect(screen.getByText('Цей склад за одним столом', { selector: 'h2' })).toBeInTheDocument();
    expect(document.querySelector('#fcfacts h2')).toHaveTextContent('Цікаві факти про сьогоднішніх гравців');
    expect(within(document.querySelector<HTMLElement>('#fctips')!).getAllByRole('heading', { level: 3 })[0]!).toHaveTextContent('Якщо я червоний');
    const txt = document.querySelector('.grid')!.textContent!;
    expect(txt).not.toMatch(/[ыэёъ]/);
  });

  it('посетителю раздел недоступен — обзор', async () => {
    await resetApp({ owner: false, hash: 'forecast-p5686' });
    stubFetch();
    render(<App />);
    await waitFor(() => expect(location.hash).toBe('#overview-p5686'));
    expect(document.querySelector('#fq')).toBeNull();
  });
});
