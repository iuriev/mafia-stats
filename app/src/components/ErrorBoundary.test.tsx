import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

const reported = vi.hoisted(() => [] as unknown[]);
vi.mock('../lib/errlog', () => ({ reportError: (e: unknown) => reported.push(e) }));

function Boom(): never {
  throw new Error('render failed');
}

afterEach(() => vi.restoreAllMocks());

describe('ErrorBoundary', () => {
  it('без ошибки показывает содержимое', () => {
    render(
      <ErrorBoundary>
        <p>ок</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('ок')).toBeInTheDocument();
  });

  it('ошибка отрисовки: сообщение, кнопка перезагрузки, отчёт об ошибке', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload });
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Что-то пошло не так');
    expect(reported).toHaveLength(1);
    expect((reported[0] as Error).message).toBe('render failed');
    await userEvent.click(screen.getByRole('button', { name: 'Перезагрузить' }));
    expect(reload).toHaveBeenCalled();
  });
});
