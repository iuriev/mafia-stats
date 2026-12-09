import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { resetApp, stubFetch } from './test/app';
import { useData } from './stores/data';
import { useSettings } from './stores/settings';

afterEach(() => vi.unstubAllGlobals());

describe('оболочка', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('рендерится: меню, заголовок, подзаголовок с числом игр, футер, канонический адрес', async () => {
    render(<App />);
    expect(screen.getByText('Обзор', { selector: 'h1' })).toBeInTheDocument();
    expect(await screen.findByText(/^KHARKIV: \d+ игр · игр клуба: \d+/)).toBeInTheDocument();
    expect(screen.getByText(/данные на 05\.12\.2026/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Первая ночь' })).toHaveAttribute('href', '#first-night-p5686');
    await waitFor(() => expect(location.hash).toBe('#overview-p5686'));
    expect(await screen.findByText('Вечер за вечером', { selector: 'h2' })).toBeInTheDocument();
    expect(document.body).not.toHaveClass('inclub');
  });

  it('шапку можно свернуть: фильтры прячутся, заголовок и подзаголовок остаются, выбор запоминается', async () => {
    render(<App />);
    await screen.findByText(/^KHARKIV: \d+ игр/);
    expect(screen.getByRole('button', { name: 'Скопировать ссылку' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Свернуть шапку' }));
    expect(screen.queryByRole('button', { name: 'Скопировать ссылку' })).toBeNull();
    expect(screen.getByText('Обзор', { selector: 'h1' })).toBeInTheDocument();
    expect(screen.getByText(/^KHARKIV: \d+ игр/)).toBeInTheDocument();
    expect(useSettings.getState().S.tbc).toBe(true);
    const open = screen.getByRole('button', { name: 'Развернуть шапку' });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(open);
    expect(screen.getByRole('button', { name: 'Скопировать ссылку' })).toBeInTheDocument();
    expect(useSettings.getState().S.tbc).toBe(false);
  });

  it('приватные пункты меню скрыты без владельца, приватная вкладка → обзор', async () => {
    history.replaceState(null, '', '/#forecast-p5686');
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    expect(screen.queryByText('Подготовка к игре')).toBeNull();
    expect(screen.queryByText('Приватное')).toBeNull();
    expect(screen.getByRole('button', { name: 'Войти' })).toBeInTheDocument();
    await waitFor(() => expect(location.hash).toBe('#overview-p5686'));
  });

  it('старая ссылка сравнения сохраняет аргумент и переключает игрока', async () => {
    history.replaceState(null, '', '/#compare.p5686-p2554');
    render(<App />);
    await waitFor(() => expect(location.hash).toBe('#compare.p5686-p2554'));
    expect(useSettings.getState().S.me).toBe(2554);
    expect(screen.getByText('Сравнение', { selector: 'h1' })).toBeInTheDocument();
  });

  it('клуб: метка в заголовке и класс body', async () => {
    history.replaceState(null, '', '/#club-p5686');
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    expect(screen.getByText('Клуб', { selector: '.clubhead' })).toBeInTheDocument();
    expect(document.body).toHaveClass('inclub');
  });

  it('выбор игрока ищет и переключает хэш', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    await user.click(screen.getByRole('button', { name: /KHARKIV/ }));
    const input = screen.getByPlaceholderText('Найти игрока');
    expect(screen.getByText(/игроков · по числу игр/)).toBeInTheDocument();
    await user.type(input, 'notsur');
    expect(screen.getByText(/^Найдено: \d+/)).toBeInTheDocument();
    const opts = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(opts[0]).toHaveTextContent('Notsure');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(location.hash).toMatch(/^#overview-f\d+$/));
    expect(useSettings.getState().S.me).toBe('f:Notsure');
    expect(await screen.findByText(/^Notsure: \d+ игр/)).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('выбор игрока: стрелки и Escape', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    await user.click(screen.getByRole('button', { name: /KHARKIV/ }));
    await user.keyboard('{ArrowDown}');
    const opts = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(opts[1]).toHaveClass('act');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('переключатель языка переводит меню на украинский и обратно', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    await user.click(screen.getByRole('button', { name: 'Укр' }));
    expect(screen.getByRole('link', { name: 'Огляд' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Перша ніч' })).toBeInTheDocument();
    expect(screen.getByText('Огляд', { selector: 'h1' })).toBeInTheDocument();
    expect(screen.getByText(/^KHARKIV: \d+ ігор · ігор клубу:/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('uk');
    expect(document.title).toBe('Мафія: статистика · Cappuccino Mafia Club');
    expect(localStorage.getItem('mafLang')).toBe('uk');
    await user.click(screen.getByRole('button', { name: 'Рус' }));
    expect(screen.getByRole('link', { name: 'Обзор' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ru');
  });

  it('фильтры пишутся в mafS2 тем же JSON', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    // источники — несколько сразу: по умолчанию imafia и fiim, emotion выключен; выключаем imafia — остаётся fiim
    for (const n of ['imafia', 'fiim']) expect(screen.getByRole('button', { name: n })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'emotion' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'emotion' }));
    expect(JSON.parse(localStorage.getItem('mafS2')!).src).toBe('all');
    await user.click(screen.getByRole('button', { name: 'imafia' }));
    expect(JSON.parse(localStorage.getItem('mafS2')!).src).toBe('fe');
    await user.click(screen.getByRole('button', { name: 'emotion' }));
    await user.selectOptions(screen.getByLabelText('Период'), '2025');
    const saved = JSON.parse(localStorage.getItem('mafS2')!);
    expect(saved).toMatchObject({ src: 'f', per: '2025', glim: 40, sort: 'n', fpick: {} });
    expect(screen.getByRole('button', { name: 'fiim' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'imafia' })).toHaveAttribute('aria-pressed', 'false');
    // последний включённый источник выключить нельзя
    expect(screen.getByRole('button', { name: 'fiim' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'imafia' }));
    await user.click(screen.getByRole('button', { name: 'emotion' }));
    expect(JSON.parse(localStorage.getItem('mafS2')!).src).toBe('all');
  });

  it('ошибка загрузки', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 })),
    );
    render(<App />);
    expect(await screen.findByText('Не удалось загрузить данные. Обнови страницу.')).toBeInTheDocument();
  });
});

describe('мобильная раскладка', () => {
  beforeEach(async () => {
    await resetApp({ mobile: true, hash: 'settings' });
    stubFetch();
  });

  it('фильтры на странице «Настройки», выбор игрока в меню, бургер открывает меню', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/^KHARKIV:/);
    expect(await screen.findByText('Настройки запоминаются на этом устройстве.')).toBeInTheDocument();
    const setBox = document.getElementById('setBox')!;
    expect(within(setBox).getByLabelText('Период')).toBeInTheDocument();
    expect(document.querySelector('.topbar .filters')).toBeEmptyDOMElement();
    expect(document.querySelector('#navF #whoBtn')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    expect(document.body).toHaveClass('navopen');
    await user.click(screen.getByRole('link', { name: 'Рассадка' }));
    expect(document.body).not.toHaveClass('navopen');
    await waitFor(() => expect(location.hash).toBe('#seats-p5686'));
  });

  it('на десктопе «Настройки» → обзор', async () => {
    await resetApp({ mobile: false, hash: 'settings-p5686' });
    stubFetch();
    render(<App />);
    await waitFor(() => expect(location.hash).toBe('#overview-p5686'));
  });
});

describe('владелец', () => {
  beforeEach(async () => {
    await resetApp({ owner: true, hash: 'nicks-p5686' });
    stubFetch();
  });

  it('приватная вкладка по прямой ссылке ждёт приватный модуль и открывается', async () => {
    render(<App />);
    expect(await screen.findByText('Ники игроков', { selector: 'a' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выйти' })).toBeInTheDocument();
    expect(await screen.findByText('Сопоставление ников', { selector: 'h2' })).toBeInTheDocument();
    expect(location.hash).toBe('#nicks-p5686');
    expect(document.body).toHaveClass('inpriv');
    expect(screen.getByText('Приватно', { selector: '.pvhead' })).toBeInTheDocument();
    act(() => useData.getState().setOV({}));
  });
});
