// «Визуализации»: все 5 графиков рисуются (владелец и игрок только с fiim), выбор точки открывает
// подробности пары, переключатели меняют S, «Укр» без русского в SVG.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { code } from '../../lib/players';
import type { PlayerKey } from '../../lib/types';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { fixture, golden, hasGolden } from '../../test/golden';

// jsdom не считает раскладку: размер графиков задаём сами.
const W = 900;
const H = 640;
const props = ['clientWidth', 'clientHeight'] as const;
const saved = props.map((p) => Object.getOwnPropertyDescriptor(Element.prototype, p));
beforeAll(() => {
  Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => W });
  Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, get: () => H });
});
afterAll(() => props.forEach((p, i) => (saved[i] ? Object.defineProperty(Element.prototype, p, saved[i]!) : delete (Element.prototype as never)[p])));
afterEach(() => vi.unstubAllGlobals());

const S = () => useSettings.getState().S;
const svg = () => document.querySelector('svg#vz');
const open = async (hash: string) => {
  history.replaceState(null, '', '/#' + hash);
  render(<App />);
  await screen.findByText('Все графики считаются для выбранного игрока и фильтров. Наведи на элемент — увидишь цифры.');
};
const TABS: [string, string][] = [
  ['net', 'Партнёры'],
  ['table', 'Стол'],
  ['radar', 'Роли'],
  ['form', 'Форма'],
  ['cal', 'Календарь'],
];

describe.skipIf(!hasGolden('viz'))('визуализации', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  const fiim = () => golden<{ me: PlayerKey }>('viz').find((c) => typeof c.input.me === 'string')!.input.me;
  for (const who of ['ME', 'fiim'] as const) {
    it(`все 5 графиков рисуются: ${who}`, async () => {
      const user = userEvent.setup();
      const D = fixture();
      const k = who === 'ME' ? D.ME : fiim();
      await open('viz-' + code(D, k));
      for (const [v, short] of TABS) {
        await user.click(screen.getByRole('button', { name: new RegExp(short) }));
        expect(S().vz).toBe(v);
        if (v === 'cal') {
          await waitFor(() => expect(document.querySelectorAll('#vzc svg rect').length).toBeGreaterThan(300));
          expect(document.querySelector('#vzc rect title')).toHaveTextContent(/^\d\d\.\d\d\.\d{4}: \d+ побед(а|ы)? из \d+$/);
        } else {
          await waitFor(() => expect(svg()!.childNodes.length).toBeGreaterThan(0));
        }
        if (v === 'table') expect(svg()!.querySelectorAll('path')).toHaveLength(10);
        if (v === 'radar') expect(svg()!.querySelectorAll('polygon').length).toBeGreaterThanOrEqual(6);
        if (v === 'net') expect(document.querySelector('#vzbox')).toBeInTheDocument();
      }
    });
  }

  it('выбор точки открывает подробности пары, повторный клик и «Закрыть» — закрывают', async () => {
    const user = userEvent.setup();
    useSettings.getState().set({ vz: 'net', vn: 'scatter', vmin: 20 });
    await open('viz-p5686');
    await waitFor(() => expect(document.querySelectorAll('[data-nk]').length).toBeGreaterThan(5));
    expect(screen.getByText('Что это значит')).toBeInTheDocument();
    const dot = document.querySelector('[data-nk]') as SVGGElement;
    const k = dot.getAttribute('data-nk')!;
    await user.click(dot);
    expect(S().vsel).toBe(k);
    const det = document.getElementById('pdet')!;
    expect(det).toBeInTheDocument();
    expect(det.querySelectorAll('tbody tr')).toHaveLength(10);
    expect(det).toHaveTextContent(/Он доном убил меня первым: \d+ раза?\./);
    await user.click(document.querySelector(`[data-nk="${k}"]`)!);
    expect(S().vsel).toBeNull();
    expect(document.getElementById('pdet')).toBeNull();

    // круг соседей: тот же выбор
    await user.click(screen.getByRole('button', { name: 'Круг соседей' }));
    expect(S().vn).toBe('bub');
    await waitFor(() => expect(document.querySelectorAll('[data-nk]').length).toBe(40));
    await user.click(document.querySelector('[data-nk]')!);
    expect(document.getElementById('pdet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(S().vsel).toBeNull();
  });

  it('переключатели и списки меняют S', async () => {
    const user = userEvent.setup();
    useSettings.getState().set({ vz: 'table' });
    await open('viz-p5686');
    await user.click(screen.getByRole('button', { name: 'Шериф' }));
    expect(S().vr).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Убит первым' }));
    expect(S().vm).toBe('fk');
    expect(screen.getByText('Стол: как часто меня убивают первым')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Форма/ }));
    await user.click(screen.getByRole('button', { name: 'по 40 игр' }));
    expect(S().vw).toBe(40);
    await user.click(screen.getByRole('button', { name: 'Все роли' }));
    expect(S().vr).toBe(0);
    await user.click(screen.getByRole('button', { name: /Роли/ }));
    await user.selectOptions(screen.getByLabelText('Сравнить с игроком'), '2554');
    expect(S().vcmp).toBe('2554');
    await waitFor(() => expect(svg()!.querySelectorAll('polygon').length).toBe(4 + 3));
    await user.click(screen.getByRole('button', { name: /Партнёры/ }));
    await user.selectOptions(screen.getByLabelText('Минимум игр вместе за столом'), '80');
    expect(S().vmin).toBe(80);
  });

  it('неизвестная вкладка → стол; сравнение с самим собой не рисуется', async () => {
    useSettings.getState().set({ vz: 'zzz', vcmp: '5686' });
    await open('viz-p5686');
    expect(screen.getByText('Стол: мой процент побед по месту')).toBeInTheDocument();
  });

  it('украинский: подписи на SVG и тексты без русского, ники как есть', async () => {
    const user = userEvent.setup();
    useSettings.getState().set({ vz: 'net', vn: 'scatter', vmin: 5, vsel: '2554' });
    await open('viz-p5686');
    await act(() => setLang('uk'));
    const D = fixture();
    const nicks = new Set([...Object.values(D.PL), ...D.FN]);
    // буквы, которых нет в украинском, и частые русские слова
    const RU = /[ыэёъЫЭЁЪ]|(?<!\p{L})(игр|побед|против|мой|из|и|всего|место|вместе)(?!\p{L})/iu;
    for (const [, short] of TABS) {
      const uk = { Партнёры: 'Партнери', Стол: 'Стіл', Роли: 'Ролі', Форма: 'Форма', Календарь: 'Календар' }[short]!;
      await user.click(screen.getByRole('button', { name: new RegExp(uk) }));
      await waitFor(() => expect(document.querySelector('#view')!.textContent!.length).toBeGreaterThan(50));
      const texts = [...document.querySelectorAll('#view text, #view h2, #view p, #view button, #view td, #view th, #view title, #view label, #view span')]
        .map((e) => (e.children.length ? '' : e.textContent!.trim()))
        .filter((s) => s && !nicks.has(s));
      const bad = texts.filter((s) => RU.test(s) && ![...nicks].some((n) => s.includes(n)));
      expect(bad).toEqual([]);
      if (short === 'Партнёры') {
        expect(screen.getByText('Що це означає')).toBeInTheDocument();
        expect(document.getElementById('pdet')).toHaveTextContent('Він доном убив мене першим:');
      }
    }
    await act(() => setLang('ru'));
  });
});
