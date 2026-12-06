// «Сравнение»: экран выбора второго игрока, карточки с цифрами эталона, «⇄», поиск, украинский.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { cmpMates, cmpStat } from '../../lib/stats/compare';
import { resetApp, stubFetch } from '../../test/app';
import { ctxOf, fixture, golden, hasGolden } from '../../test/golden';
import { setLang } from '../../i18n';

afterEach(() => vi.unstubAllGlobals());

const card = (title: string) => screen.getByText(title, { selector: '.ck h3' }).closest('section')!;
/** Строка карточки по подписи: [левое значение, правое значение]. */
const row = (sec: HTMLElement, lab: string) => {
  const cl = within(sec).getByText((_, el) => !!el?.classList.contains('cl') && (el.firstChild?.textContent ?? '') === lab);
  const r = cl.closest('.cr')!;
  return [r.querySelector('.ca')!, r.querySelector('.cb')!] as const;
};

describe.skipIf(!hasGolden('compare'))('сравнение', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('без второго игрока — экран выбора с частыми соседями', async () => {
    history.replaceState(null, '', '/#compare-p5686');
    render(<App />);
    expect(await screen.findByText('Сравнить KHARKIV с игроком', { selector: 'h2' })).toBeInTheDocument();
    const mates = golden<{ fn: string; k: unknown }, [number | string, number][]>('compare').find((c) => c.input.fn === 'cmpMates' && c.input.k === 5686)!.output;
    const btns = document.querySelectorAll('#cql .wi');
    expect(btns).toHaveLength(8);
    expect(btns[0]).toHaveAttribute('data-cmp', 'p' + mates[0]![0]);
    expect(btns[0]).toHaveTextContent(`${mates[0]![1]} игр`);
    expect(document.querySelector('#cql .wi .src')).toHaveTextContent('fiim');
  });

  it('с аргументом — карточки, цифры как в эталоне', async () => {
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    expect(await screen.findByText('Общее', { selector: '.ck h3' })).toBeInTheDocument();
    const D = fixture(), ctx = ctxOf(D);
    const a = cmpStat(ctx, 5686), b = cmpStat(ctx, 2554);
    expect(a).toMatchObject({ n: 256, w: 113 });
    const who = document.querySelectorAll('.cmptop .cp');
    expect(who[0]).toHaveTextContent('KHARKIV256 игр · 44% побед');
    expect(who[1]).toHaveClass('pb');
    const gen = card('Общее');
    const [ga, gb] = row(gen, 'Игр');
    expect(ga).toHaveTextContent('256');
    expect(gb).toHaveTextContent('342');
    const [pa, pb] = row(gen, 'Процент побед');
    expect(pa.textContent).toBe('44% 256');
    expect(pb.textContent).toBe('56% 342');
    expect(pa).toHaveClass('lose');
    expect(pb).toHaveClass('win');
    const duo = card('Друг против друга');
    expect(within(duo).getByText('Игр за одним столом').nextSibling).toHaveTextContent('120');
    expect(within(duo).getByText('В одной команде: победы').nextSibling!.textContent).toBe('44% 27 из 62');
    const [oa, ob] = row(duo, 'Друг против друга: победы');
    expect([oa.textContent, ob.textContent]).toEqual(['24', '34']);
    const [la, lb] = row(card('Карты'), 'Лучшая карта');
    expect(la.textContent).toBe('дон 50% побед');
    expect(lb.textContent).toBe('дон 73% побед');
    expect(document.querySelector('.cmp .sb .pa')).toHaveStyle({ width: ((113 / 256 / (113 / 256 + 190 / 342)) * 100).toFixed(1) + '%' });
    expect(b.n).toBe(342);
  });

  it('«⇄» меняет игроков местами в адресе', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Поменять местами' }));
    await waitFor(() => expect(location.hash).toBe('#compare.p5686-p2554'));
    await waitFor(() => expect(document.querySelector('.cmptop .cp.pa b')).toHaveTextContent(fixture().PL[2554]!));
    expect(document.querySelector('.cmptop .cp.pb b')).toHaveTextContent('KHARKIV');
  });

  it('поиск находит игрока и открывает сравнение; клик вне поля закрывает список', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    const input = await screen.findByLabelText('Сравнить с другим игроком');
    expect(document.getElementById('cql')).toBeNull();
    await user.type(input, 'notsur');
    expect(within(document.getElementById('cql')!).getByRole('button', { name: /Notsure/ })).toBeInTheDocument();
    await user.click(document.body);
    expect(document.getElementById('cql')).toBeNull();
    await user.type(input, 'e');
    await user.click(within(document.getElementById('cql')!).getByRole('button', { name: /Notsure/ }));
    await waitFor(() => expect(location.hash).toMatch(/^#compare\.f\d+-p5686$/));
    expect(await screen.findByText('Notsure', { selector: '.cp.pb b' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Сравнить с другим игроком'), 'zzzzqqq');
    expect(screen.getByText('Никого не нашлось')).toBeInTheDocument();
  });

  it('тот же игрок в аргументе — экран выбора; мемо соседей совпадает с эталоном', async () => {
    history.replaceState(null, '', '/#compare.p5686-p5686');
    render(<App />);
    expect(await screen.findByText(/^Сравнить KHARKIV/)).toBeInTheDocument();
    expect(cmpMates(ctxOf(fixture()), 5686, 8)[0]![0]).toBe(2554);
  });

  it('по-украински: подписи переведены, ник нет', async () => {
    history.replaceState(null, '', '/#compare.p2554-p5686');
    await setLang('uk');
    render(<App />);
    expect(await screen.findByText('Загальне', { selector: '.ck h3' })).toBeInTheDocument();
    expect(screen.getByText('Мирний: перемоги')).toBeInTheDocument();
    expect(screen.getByText('В одній команді: перемоги')).toBeInTheDocument();
    expect(document.querySelector('.cmptop .cp.pa')).toHaveTextContent('KHARKIV256 ігор · 44% перемог');
    expect(document.querySelector('.cmp .note')).toHaveTextContent(/^Усі ігри imafia і fiim/);
    await setLang('ru');
  });
});
