// «Разбор игры» по адресу #analysis.<id>-<код> у посетителя: сводка, игроки, ход игры, время → диалог, «Укр».
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { resetVideos } from '../../stores/videos';
import { resetApp } from '../../test/app';
import { fixture, hasGolden } from '../../test/golden';
import { AN_GAME, stubFetchVideos } from '../../test/videos';

afterEach(() => vi.unstubAllGlobals());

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
    expect(document.querySelector('.anh h2')).toHaveTextContent('imafia · игра #190 · 02.12.2026');
    expect(document.querySelector('.anres')).toHaveTextContent('Победа мафии · мафия: 4, 8, 10');
    expect(screen.getByRole('link', { name: '← К видео с играми' })).toHaveAttribute('href', '#videos-p5686');
    const pl = document.querySelectorAll('.anp');
    expect(pl).toHaveLength(3);
    expect(pl[1]).toHaveClass('me');
    expect(pl[1]).toHaveTextContent('2KHARKIVМирный+0.4▼KHARKIV ошибся.Речи:20:3440:00');
    expect(within(pl[1] as HTMLElement).getByLabelText('навредил своей команде')).toBeInTheDocument();
    expect(pl[0]).toHaveTextContent('Шериф');
    const tl = document.querySelectorAll('.pan .vdl li');
    expect(tl).toHaveLength(2);
    expect(tl[0]).toHaveTextContent('16:40День 1. Первый круг.');
    expect(tl[1]!.querySelector('.vdt.nt')).not.toBeNull();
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
    expect(document.querySelector('.anres')).toHaveTextContent('Перемога мафії · мафія: 4, 8, 10');
    expect(document.querySelector('.ankey')).toHaveTextContent('Вирішальний момент: 33:20 Решающий момент игры.');
    expect(screen.getByRole('link', { name: '← До відео з іграми' })).toBeInTheDocument();
    expect(document.querySelectorAll('.anp')[1]).toHaveTextContent('KHARKIVМирний');
    expect(screen.getByText('Сводка разбора игры.')).toBeInTheDocument();
  });
});
