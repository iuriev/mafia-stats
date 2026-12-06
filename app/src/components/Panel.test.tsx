import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useToc } from '../stores/toc';
import { Panel, Toc, TocProvider, tocShort } from './Panel';

const setMobile = (v: boolean) => act(() => (globalThis as unknown as { __setMobile: (v: boolean) => void }).__setMobile(v));

afterEach(() => {
  setMobile(false);
  vi.restoreAllMocks();
});

function Page({ extra = false }: { extra?: boolean }) {
  return (
    <TocProvider>
      <Toc />
      <Panel title="Процент побед по ходу игр" />
      {extra && <Panel title="По годам" />}
      <Panel title="Вечер за вечером" />
      <Panel title="Без оглавления" toc={false} />
    </TocProvider>
  );
}

describe('оглавление', () => {
  it('tocShort: короткие названия и обрезка', () => {
    expect(tocShort('Вечер за вечером')).toEqual({ key: 'Вечера', cut: false });
    expect(tocShort('Очень длинный заголовок панели без двоеточия')).toEqual({ key: 'Очень длинный заголов…', cut: true });
  });

  it('панели регистрируются в порядке документа и снимаются при размонтировании', () => {
    const { rerender, unmount } = render(<Page />);
    expect(useToc.getState().items.map((e) => e.title)).toEqual(['Процент побед по ходу игр', 'Вечер за вечером']);
    rerender(<Page extra />);
    expect(useToc.getState().items.map((e) => e.title)).toEqual(['Процент побед по ходу игр', 'По годам', 'Вечер за вечером']);
    unmount();
    expect(useToc.getState().items).toEqual([]);
  });

  it('на десктопе не показывается, на мобильном — кнопки; клик прокручивает к панели', async () => {
    const scroll = vi.spyOn(window, 'scrollTo');
    render(<Page extra />);
    expect(screen.queryByRole('navigation', { name: 'Разделы страницы' })).toBeNull();
    setMobile(true);
    const nav = screen.getByRole('navigation', { name: 'Разделы страницы' });
    expect([...nav.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Динамика', 'По годам', 'Вечера']);
    await userEvent.click(screen.getByRole('button', { name: 'По годам' }));
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }));
  });

  it('одна панель — оглавления нет', () => {
    setMobile(true);
    render(
      <TocProvider>
        <Toc />
        <Panel title="По годам" />
      </TocProvider>,
    );
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
