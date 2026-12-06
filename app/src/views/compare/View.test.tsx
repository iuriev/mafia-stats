// «Сравнение»: экран выбора второго игрока, карточки с цифрами эталона, «⇄», выпадающие списки справа и слева,
// пара в адресе не меняет игрока сайта, подзаголовок, украинский.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { cmpMates, cmpStat } from '../../lib/stats/compare';
import { resetApp, stubFetch } from '../../test/app';
import { ctxOf, fixture, golden, hasGolden } from '../../test/golden';
import { setLang } from '../../i18n';
import { useSettings } from '../../stores/settings';

afterEach(() => vi.unstubAllGlobals());

const card = (title: string) => screen.getByText(title, { selector: 'section > h3' }).closest('section')!;
/** Строка карточки по подписи: [левое значение, правое значение]. */
const row = (sec: HTMLElement, lab: string) => {
  const cl = within(sec).getByText((_, el) => (el?.firstChild?.textContent ?? '') === lab && !!el?.parentElement?.querySelector(':scope > [data-side]'));
  const r = cl.parentElement!;
  return [r.querySelector(':scope > [data-side="a"]')!, r.querySelector(':scope > [data-side="b"]')!] as const;
};

describe.skipIf(!hasGolden('compare'))('сравнение', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('без второго игрока — экран выбора: в списке сначала частые соседи', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#compare-p5686');
    render(<App />);
    expect(await screen.findByText('Сравнить KHARKIV с игроком', { selector: 'h2' })).toBeInTheDocument();
    const mates = golden<{ fn: string; k: unknown }, [number | string, number][]>('compare').find(
      (c) => c.input.fn === 'cmpMates' && c.input.k === 5686,
    )!.output;
    const btn = screen.getByRole('button', { name: 'Второй игрок' });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect(btn).toHaveTextContent('Выбрать игрока');
    await user.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    const opts = within(screen.getByRole('listbox', { name: 'Второй игрок' })).getAllByRole('option');
    expect(opts.slice(0, 8).map((o) => o.getAttribute('data-code'))).toEqual(
      mates.map(([k]) => (typeof k === 'number' ? 'p' + k : expect.stringMatching(/^f\d+$/))),
    );
    // KHARKIV слева — его в списке нет
    expect(opts.some((o) => /KHARKIV/.test(o.textContent ?? ''))).toBe(false);
    expect(screen.getByText(/игроков · сначала частые соседи$/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('searchbox', { name: 'Найти игрока' })).toHaveFocus());
    await user.click(opts[0]!);
    await waitFor(() => expect(location.hash).toBe(`#compare.p${mates[0]![0]}-p5686`));
    expect(await screen.findByText('Общее', { selector: 'section > h3' })).toBeInTheDocument();
  });

  it('с аргументом — карточки, цифры как в эталоне', async () => {
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    expect(await screen.findByText('Общее', { selector: 'section > h3' })).toBeInTheDocument();
    const D = fixture(),
      ctx = ctxOf(D);
    const a = cmpStat(ctx, 5686),
      b = cmpStat(ctx, 2554);
    expect(a).toMatchObject({ n: 256, w: 113 });
    const who = document.querySelectorAll('[data-who]');
    expect(who[0]).toHaveTextContent('KHARKIV256 игр · 44% побед');
    expect(who[1]).toHaveAttribute('data-who', 'pb');
    const gen = card('Общее');
    const [ga, gb] = row(gen, 'Игр');
    expect(ga).toHaveTextContent('256');
    expect(gb).toHaveTextContent('342');
    const [pa, pb] = row(gen, 'Процент побед');
    expect(pa.textContent).toBe('44% 256');
    expect(pb.textContent).toBe('56% 342');
    expect(pa).toHaveAttribute('data-tone', 'lose');
    expect(pb).toHaveAttribute('data-tone', 'win');
    const duo = card('Друг против друга');
    expect(within(duo).getByText('Игр за одним столом').nextSibling).toHaveTextContent('120');
    expect(within(duo).getByText('В одной команде: победы').nextSibling!.textContent).toBe('44% 27 из 62');
    const [oa, ob] = row(duo, 'Друг против друга: победы');
    expect([oa.textContent, ob.textContent]).toEqual(['24', '34']);
    const [la, lb] = row(card('Карты'), 'Лучшая карта');
    expect(la.textContent).toBe('дон 50% побед');
    expect(lb.textContent).toBe('дон 73% побед');
    expect(document.querySelector('[data-bar="a"]')).toHaveStyle({ width: ((113 / 256 / (113 / 256 + 190 / 342)) * 100).toFixed(1) + '%' });
    expect(b.n).toBe(342);
  });

  it('«⇄» меняет игроков местами в адресе, игрок сайта остаётся', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Поменять местами' }));
    await waitFor(() => expect(location.hash).toBe('#compare.p2554.p5686-p5686'));
    await waitFor(() => expect(document.querySelector('[data-who="pa"] b')).toHaveTextContent(fixture().PL[2554]!));
    expect(document.querySelector('[data-who="pb"] b')).toHaveTextContent('KHARKIV');
    expect(useSettings.getState().S.me).toBe(5686);
    // обратно — снова короткий вид
    await user.click(screen.getByRole('button', { name: 'Поменять местами' }));
    await waitFor(() => expect(location.hash).toBe('#compare.p2554-p5686'));
  });

  it('пара без игрока сайта: выбор слева, ⇄, подзаголовок; другая вкладка — снова игрок сайта', async () => {
    const user = userEvent.setup();
    const PL = fixture().PL;
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    const left = await screen.findByRole('button', { name: 'Игрок слева: KHARKIV' });
    expect(left).toHaveTextContent(/^KKHARKIV256 игр · 44% побед$/);
    // карточки и есть кнопки списков: других выпадающих списков в разделе нет
    expect(left).toHaveAttribute('data-who', 'pa');
    expect(
      within(screen.getByRole('main'))
        .getAllByRole('button', { expanded: false })
        .filter((b) => b.hasAttribute('aria-haspopup')),
    ).toHaveLength(2);
    expect(screen.getByRole('button', { name: `Игрок справа: ${PL[2554]}` })).toBeInTheDocument();
    await user.click(left);
    // справа стоит 2554 — его нет в списке слева; KHARKIV — отмечен
    const list = screen.getByRole('listbox', { name: 'Игрок слева' });
    expect(within(list).queryByRole('option', { name: new RegExp(PL[2554]!) })).toBeNull();
    expect(within(list).getByRole('option', { name: /KHARKIV/ })).toHaveAttribute('aria-selected', 'true');
    await user.type(screen.getByRole('searchbox', { name: 'Найти игрока' }), 'notsur');
    await user.click(within(list).getByRole('option', { name: /Notsure/ }));
    await waitFor(() => expect(location.hash).toMatch(/^#compare\.f\d+\.p2554-p5686$/));
    expect(await screen.findByText('Notsure', { selector: '[data-who="pa"] b' })).toBeInTheDocument();
    expect(document.querySelector('[data-who="pb"] b')).toHaveTextContent(PL[2554]!);
    expect(useSettings.getState().S.me).toBe(5686);
    expect(document.getElementById('whoName')).toHaveTextContent('KHARKIV');
    expect(document.getElementById('sub')).toHaveTextContent(`Notsure и ${PL[2554]}: все игры imafia и fiim, без фильтров`);
    // замена справа сохраняет левого
    const fcode = location.hash.match(/^#compare\.(f\d+)\./)![1];
    await user.click(screen.getByRole('button', { name: `Игрок справа: ${PL[2554]}` }));
    await user.type(screen.getByRole('searchbox', { name: 'Найти игрока' }), 'kharkiv');
    await user.click(within(screen.getByRole('listbox', { name: 'Игрок справа' })).getByRole('option', { name: /KHARKIV/ }));
    await waitFor(() => expect(location.hash).toBe(`#compare.${fcode}.p5686-p5686`));
    await user.click(screen.getByRole('button', { name: 'Поменять местами' }));
    await waitFor(() => expect(location.hash).toBe(`#compare.${fcode}-p5686`));
    expect(document.querySelector('[data-who="pa"] b')).toHaveTextContent('KHARKIV');
    // переход на другую вкладку — игрок сайта прежний
    await user.click(screen.getByRole('link', { name: 'Соперники' }));
    await waitFor(() => expect(location.hash).toBe('#rivals-p5686'));
    expect(await screen.findByText(/^KHARKIV:/, { selector: '#sub' })).toBeInTheDocument();
  });

  it('список справа: клавиши ↑↓ Enter Esc, клик снаружи закрывает, «Никого не нашлось»', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#compare.p2554-p5686');
    render(<App />);
    const right = await screen.findByRole('button', { name: /^Игрок справа: / });
    await user.click(right);
    expect(screen.getByRole('listbox', { name: 'Игрок справа' })).toBeInTheDocument();
    await user.click(document.body);
    expect(screen.queryByRole('listbox', { name: 'Игрок справа' })).toBeNull();
    await user.click(right);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(right).toHaveFocus();
    // повторный клик по кнопке закрывает список
    await user.click(right);
    await user.click(right);
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.click(right);
    const q = screen.getByRole('searchbox', { name: 'Найти игрока' });
    await user.type(q, 'zzzzqqq');
    expect(screen.getByText('Никого не нашлось')).toBeInTheDocument();
    expect(screen.getByText('Найдено: 0')).toBeInTheDocument();
    await user.clear(q);
    await user.type(q, 'notsur');
    const opts = within(screen.getByRole('listbox', { name: 'Игрок справа' })).getAllByRole('option');
    await user.type(q, '{ArrowDown}{ArrowDown}{ArrowUp}{ArrowUp}{ArrowUp}');
    // KHARKIV слева — в списке справа его нет
    expect(opts.some((o) => /KHARKIV/.test(o.textContent ?? ''))).toBe(false);
    const code0 = opts[0]!.getAttribute('data-code');
    await user.type(q, '{Enter}');
    await waitFor(() => expect(location.hash).toBe(`#compare.${code0}-p5686`));
    const now = await screen.findByRole('button', { name: /^Игрок справа: Notsure/ });
    // тот же игрок — адрес не меняется
    await user.click(now);
    await user.type(screen.getByRole('searchbox', { name: 'Найти игрока' }), 'notsur{Enter}');
    expect(location.hash).toBe(`#compare.${code0}-p5686`);
    expect(screen.queryByRole('listbox')).toBeNull();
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
    expect(await screen.findByText('Загальне', { selector: 'section > h3' })).toBeInTheDocument();
    expect(screen.getByText('Мирний: перемоги')).toBeInTheDocument();
    expect(screen.getByText('В одній команді: перемоги')).toBeInTheDocument();
    expect(document.querySelector('[data-who="pa"]')).toHaveTextContent('KHARKIV256 ігор · 44% перемог');
    expect(screen.getByText(/^Усі ігри imafia і fiim/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Гравець ліворуч: KHARKIV' })).toHaveTextContent('256 ігор · 44% перемог');
    await setLang('ru');
  });
});
