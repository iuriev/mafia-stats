// «Видео с играми» у посетителя (без входа): карточки, речи, «Показать ещё», диалог YouTube, embed=0, «Укр».
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { resetApp } from '../../test/app';
import { fixture, hasGolden } from '../../test/golden';
import { AN_GAME, NOEMBED_GAME, stubFetchVideos, unstubVideos, VLIST } from '../../test/videos';
import { resetVideos } from '../../stores/videos';

afterEach(() => {
  unstubVideos();
  vi.unstubAllGlobals();
});

describe.skipIf(!hasGolden('videos'))('видео с играми', () => {
  beforeEach(async () => {
    await resetApp();
    resetVideos();
  });

  it('видны посетителю: пункт меню, карточки, речи игрока, без метки «Приватно»', async () => {
    const f = stubFetchVideos(fixture());
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    const card = (await screen.findAllByText(/слот 2/, { selector: 'article h3 span' }))[0]!.closest('article')!;
    expect(location.hash).toBe('#videos-p5686');
    expect(f.mock.calls.some(([u]) => String(u) === '/videos.json')).toBe(true);
    expect(document.querySelector('.nav a.on')).toHaveTextContent('Видео с играми');
    expect(document.querySelector('.nav a.on')).not.toHaveClass('pv');
    expect(document.querySelector('.pvhead')).toBeNull();
    expect(document.body).not.toHaveClass('inpriv');
    expect(screen.getByText(/^Игр KHARKIV с видео: \d+ из \d+, речи размечены в 2\./)).toBeInTheDocument();
    // первая карточка — club-190 (самая новая из игр с речами)
    expect(card.querySelector('h3')).toHaveTextContent('imafia · игра #190');
    expect(card.querySelector('h3')).toHaveTextContent('Мирный · поражение · 3 в 3');
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('20:34в 0 Речь KHARKIV в первый день.');
    expect(items[1]).toHaveTextContent('при 7 · последнее слово (заголосован) Последнее слово KHARKIV.');
    expect(within(card).getByRole('link', { name: 'Разбор игры →' })).toHaveAttribute('href', `#analysis.${AN_GAME}-p5686`);
    expect(card.querySelector('summary')).toHaveTextContent('Стол и итог: победа мафии · 3 в 3 · мафия 4, 8, 10');
  });

  it('у владельца — тот же публичный раздел (не приватная заглушка)', async () => {
    await resetApp({ owner: true });
    stubFetchVideos(fixture());
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    expect(await screen.findAllByText(/слот/, { selector: 'article h3 span' })).not.toHaveLength(0);
    expect(document.querySelector('.nav a.on')).toHaveTextContent('Видео с играми');
    expect(document.querySelector('.nav a.on')).not.toHaveClass('pv');
  });

  it('«Показать ещё» по 30', async () => {
    stubFetchVideos(fixture());
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    await screen.findAllByText(/слот/, { selector: 'article h3 span' });
    expect(document.querySelectorAll('article')).toHaveLength(30);
    const more = document.getElementById('vdMore')!;
    const rest = +more.textContent!.match(/\((\d+)\)/)![1]!;
    await userEvent.click(more);
    expect(document.querySelectorAll('article')).toHaveLength(30 + Math.min(30, rest));
  });

  it('кнопка времени открывает диалог с youtube-nocookie; embed=0 — новая вкладка', async () => {
    stubFetchVideos(fixture());
    const open = vi.fn();
    vi.stubGlobal('open', open);
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    const btn = await screen.findByRole('button', { name: '20:34' });
    await userEvent.click(btn);
    const dlg = document.getElementById('vidDlg') as HTMLDialogElement;
    expect(dlg.open).toBe(true);
    expect(document.getElementById('vdIf')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/vidA?start=1231&autoplay=1&playsinline=1&rel=0');
    expect(document.getElementById('vdExt')).toHaveAttribute('href', 'https://youtu.be/vidA?t=1231');
    await userEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(dlg.open).toBe(false);

    const card = [...document.querySelectorAll('article')].find((a) => a.querySelector('h3')!.textContent!.includes('#' + NOEMBED_GAME.slice(5)))!;
    await userEvent.click(within(card as HTMLElement).getByRole('button', { name: /Игра с начала/ }));
    expect(open).toHaveBeenCalledWith('https://youtu.be/vidB?t=47', '_blank', 'noopener');
  });

  it('ошибка загрузки базы — сообщение', async () => {
    stubFetchVideos(fixture(), { fail: true });
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    expect(await screen.findByText('Не удалось загрузить базу видео. Обнови страницу.')).toBeInTheDocument();
  });

  it('«Укр» переводит подписи, речи и ники остаются', async () => {
    stubFetchVideos(fixture());
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    await screen.findAllByText(/слот/, { selector: 'article h3 span' });
    await setLang('uk');
    const card = (await screen.findAllByText(/слот 2/, { selector: 'article h3 span' }))[0]!.closest('article')!;
    expect(card.querySelector('h3')).toHaveTextContent('Мирний · поразка · 3 у 3');
    expect(within(card).getAllByRole('listitem')[1]).toHaveTextContent('при 7 · останнє слово (заголосований) Последнее слово KHARKIV.');
    expect(within(card).getByRole('link', { name: 'Розбір гри →' })).toBeInTheDocument();
    expect(card.querySelector('summary')).toHaveTextContent('Стіл і підсумок: перемога мафії · 3 у 3 · мафія 4, 8, 10');
    expect(screen.getByText(/^Ігор KHARKIV з відео:/)).toBeInTheDocument();
    expect(within(card).getAllByRole('button', { name: /Гра з початку/ })).toHaveLength(1);
  });

  it('по частям (после сборки): список, речи — из файла игры; полная база не качается', async () => {
    const f = stubFetchVideos(fixture(), { split: true });
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    const card = (await screen.findAllByText(/слот 2/, { selector: 'article h3 span' }))[0]!.closest('article')!;
    expect(screen.getByText(/^Игр KHARKIV с видео: \d+ из \d+, речи размечены в 2\./)).toBeInTheDocument();
    expect(await within(card).findByText(/Речь KHARKIV в первый день\./)).toBeInTheDocument();
    expect(card).not.toHaveAttribute('aria-busy');
    const u = f.mock.calls.map(([x]) => String(x));
    expect(u).toContain(VLIST);
    expect(u.filter((x) => x.startsWith('/assets/v/')).sort()).toEqual([`/assets/v/${NOEMBED_GAME}-test000000.json`, `/assets/v/${AN_GAME}-test000000.json`]);
    expect(u.some((x) => x.endsWith('videos.json') || x.includes('/videos-'))).toBe(false);
  });

  it('речи грузятся, когда карточка подходит к экрану (IntersectionObserver)', async () => {
    const seen: ((e: { isIntersecting: boolean }[]) => void)[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          seen.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    const f = stubFetchVideos(fixture(), { split: true });
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    const card = (await screen.findAllByText(/слот 2/, { selector: 'article h3 span' }))[0]!.closest('article')!;
    expect(within(card).getByText('Загружаю речи…')).toBeInTheDocument();
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(f.mock.calls.some(([x]) => String(x).startsWith('/assets/v/'))).toBe(false);
    act(() => seen.forEach((cb) => cb([{ isIntersecting: false }])));
    expect(f.mock.calls.some(([x]) => String(x).startsWith('/assets/v/'))).toBe(false);
    act(() => seen.forEach((cb) => cb([{ isIntersecting: true }])));
    expect(await within(card).findByText(/Речь KHARKIV в первый день\./)).toBeInTheDocument();
  });

  it('файл игры не загрузился — «Не удалось загрузить речи.» и «Повторить»', async () => {
    stubFetchVideos(fixture(), { split: true, failGames: [AN_GAME], fail: true });
    history.replaceState(null, '', '/#videos-p5686');
    render(<App />);
    expect(await screen.findByText(/Не удалось загрузить речи\./)).toBeInTheDocument();
    stubFetchVideos(fixture(), { split: true });
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText(/Речь KHARKIV в первый день\./)).toBeInTheDocument();
    expect(screen.queryByText(/Не удалось загрузить речи\./)).toBeNull();
  });
});
