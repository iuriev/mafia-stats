// «Разбор игры» по адресу #analysis.<id>-<код> у посетителя: сводка, игроки, ход игры, время → диалог, «Укр».
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { resetVideos } from '../../stores/videos';
import { resetApp } from '../../test/app';
import { fixture, hasGolden } from '../../test/golden';
import { AN_GAME, stubFetchVideos, unstubVideos, VLIST } from '../../test/videos';

/** Панель раздела по заголовку h2. */
const panel = (title: string) => screen.getByText(title, { selector: 'h2' }).closest<HTMLElement>('.pan')!;

afterEach(() => {
  unstubVideos();
  vi.unstubAllGlobals();
});

describe.skipIf(!hasGolden('videos'))('разбор игры', () => {
  beforeEach(async () => {
    await resetApp();
    resetVideos();
    stubFetchVideos(fixture());
  });

  it('открывается по адресу у посетителя; меню подсвечивает «Видео с играми»', async () => {
    history.replaceState(null, '', `/#analysis.${AN_GAME}-p5686`);
    render(<App />);
    expect(await screen.findByText('Сводка разбора игры.')).toBeInTheDocument();
    expect(location.hash).toBe(`#analysis.${AN_GAME}-p5686`);
    expect(document.querySelector('.nav a.on')).toHaveTextContent('Видео с играми');
    expect(document.querySelector('#title')).toHaveTextContent('Разбор игры');
    expect(document.querySelector('.pvhead')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /^imafia · игра #190/ })).toHaveTextContent('imafia · игра #190 · 02.12.2026');
    expect(screen.getByText('Победа мафии').parentElement).toHaveTextContent('Победа мафии · мафия: 4, 8, 10');
    expect(screen.getByRole('link', { name: '← К видео с играми' })).toHaveAttribute('href', '#videos-p5686');
    const pl = within(panel('Игроки')).getAllByRole('listitem');
    expect(pl).toHaveLength(3);
    expect(pl[1]).toHaveAttribute('data-me');
    expect(pl[1]).toHaveTextContent('2KHARKIVМирный+0.4▼KHARKIV ошибся.Речи:20:3440:00');
    expect(within(pl[1] as HTMLElement).getByLabelText('навредил своей команде')).toBeInTheDocument();
    // значок ▲/▼ — картинка с подписью: без role у <span> aria-label читалками не озвучивается
    expect(within(pl[1] as HTMLElement).getByRole('img', { name: 'навредил своей команде' })).toHaveTextContent('▼');
    expect(pl[0]).toHaveTextContent('Шериф');
    const tl = within(panel('Ход игры')).getAllByRole('listitem');
    expect(tl).toHaveLength(2);
    expect(tl[0]).toHaveTextContent('16:40День 1. Первый круг.');
    expect(within(tl[1]!).queryByRole('button')).toBeNull(); // без времени — пустое место вместо кнопки
  });

  it('время в ходе игры открывает диалог с нужным местом', async () => {
    history.replaceState(null, '', `/#analysis.${AN_GAME}-p5686`);
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: '33:20' })); // решающий момент 2000 с
    expect((document.getElementById('vidDlg') as HTMLDialogElement).open).toBe(true);
    expect(document.getElementById('vdIf')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/vidA?start=1997&autoplay=1&playsinline=1&rel=0');
  });

  it('нет разбора — сообщение и ссылка назад', async () => {
    history.replaceState(null, '', '/#analysis.club-188-p5686');
    render(<App />);
    expect(await screen.findByText('Разбора этой игры пока нет.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← К видео с играми' })).toBeInTheDocument();
  });

  it('«Укр» переводит подписи, тексты разбора и ники остаются', async () => {
    history.replaceState(null, '', `/#analysis.${AN_GAME}-p5686`);
    render(<App />);
    await screen.findByText('Сводка разбора игры.');
    await setLang('uk');
    expect(await screen.findByText('Перебіг гри')).toBeInTheDocument();
    expect(screen.getByText('Гравці')).toBeInTheDocument();
    expect(screen.getByText('Перемога мафії').parentElement).toHaveTextContent('Перемога мафії · мафія: 4, 8, 10');
    expect(screen.getByText('Вирішальний момент:').parentElement).toHaveTextContent('Вирішальний момент: 33:20 Решающий момент игры.');
    expect(screen.getByRole('link', { name: '← До відео з іграми' })).toBeInTheDocument();
    expect(within(panel('Гравці')).getAllByRole('listitem')[1]).toHaveTextContent('KHARKIVМирний');
    expect(screen.getByText('Сводка разбора игры.')).toBeInTheDocument();
  });

  it('по частям (после сборки): разбор — из файла игры', async () => {
    const f = stubFetchVideos(fixture(), { split: true });
    history.replaceState(null, '', `/#analysis.${AN_GAME}-p5686`);
    render(<App />);
    expect(await screen.findByText('Сводка разбора игры.')).toBeInTheDocument();
    expect(within(panel('Игроки')).getAllByRole('listitem')[1]).toHaveTextContent('Речи:20:3440:00');
    const u = f.mock.calls.map(([x]) => String(x));
    expect(u).toEqual(expect.arrayContaining([VLIST, `/assets/v/${AN_GAME}-test000000.json`]));
    expect(u.some((x) => x.endsWith('videos.json') || x.includes('/videos-'))).toBe(false);
  });

  it('файл игры не загрузился — сообщение и «Повторить»', async () => {
    stubFetchVideos(fixture(), { split: true, failGames: [AN_GAME], fail: true });
    history.replaceState(null, '', `/#analysis.${AN_GAME}-p5686`);
    render(<App />);
    expect(await screen.findByText(/Не удалось загрузить разбор\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← К видео с играми' })).toBeInTheDocument();
    stubFetchVideos(fixture(), { split: true });
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Сводка разбора игры.')).toBeInTheDocument();
  });

  it('ошибка базы видео — сообщение', async () => {
    stubFetchVideos(fixture(), { fail: true });
    history.replaceState(null, '', `/#analysis.${AN_GAME}-p5686`);
    render(<App />);
    expect(await screen.findByText('Не удалось загрузить базу видео. Обнови страницу.')).toBeInTheDocument();
  });
});
