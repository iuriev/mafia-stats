// «Игры»: карточки и число игр как в эталоне, «Показать ещё», переключатель «Все игры клуба», фильтры итога/игрока.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { setLang } from '../../i18n';
import { code } from '../../lib/players';
import type { PlayerKey } from '../../lib/types';
import { useSettings } from '../../stores/settings';
import { resetApp, stubFetch } from '../../test/app';
import { fixture, golden, hasGolden } from '../../test/golden';

afterEach(() => vi.unstubAllGlobals());

type In = { src: string; per: string; me: PlayerKey; gr?: string; gres?: string; gpl?: string; gall?: boolean };
const gold = (me: PlayerKey, rest: Omit<In, 'src' | 'per' | 'me'> = {}) =>
  golden<In, { gres: string; ids: string[] }>('games').find((c) => {
    const { src, per, me: m, ...r } = c.input;
    return src === 'all' && per === 'all' && m === me && JSON.stringify(r) === JSON.stringify(rest);
  })!.output.ids;
const nGames = (n: number) => new RegExp(`^${n} игр[аы]?$`);
const cardIds = () => [...document.querySelectorAll('.gc')].map((e) => e.id.slice(2));

describe.skipIf(!hasGolden('games'))('игры', () => {
  beforeEach(async () => {
    await resetApp();
    stubFetch();
  });

  it('владелец: карточки как в эталоне, «Показать ещё», фильтры, все игры клуба', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/#games-p5686');
    render(<App />);
    await screen.findByRole('button', { name: 'Игры игрока' });
    const ids = gold(5686);
    expect(screen.getByText(nGames(ids.length))).toBeInTheDocument();
    expect(cardIds()).toEqual(ids.slice(0, 40));
    expect(document.querySelector('.gc .st.me')).toHaveTextContent('KHARKIV');
    await user.click(screen.getByRole('button', { name: 'Показать ещё 40' }));
    expect(cardIds()).toEqual(ids.slice(0, 80));
    expect(screen.getByText(/показано 80 из/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Моя роль'), '1');
    expect(useSettings.getState().S.glim).toBe(40);
    expect(cardIds()).toEqual(gold(5686, { gr: '1' }).slice(0, 40));
    await user.selectOptions(screen.getByLabelText('Моя роль'), '0');
    await user.selectOptions(screen.getByLabelText('Итог'), 'l');
    expect(screen.getByText(nGames(gold(5686, { gres: 'l' }).length))).toBeInTheDocument();
    // игрок + «Победы вместе с ним»
    await user.selectOptions(screen.getByLabelText('Итог'), '');
    await user.selectOptions(screen.getByLabelText('Игрок'), '2554');
    expect(cardIds()).toEqual(gold(5686, { gpl: '2554' }).slice(0, 40));
    await user.selectOptions(screen.getByLabelText('Итог'), 'ws');
    expect(cardIds()).toEqual(gold(5686, { gpl: '2554', gres: 'ws' }));
    // сброс игрока: «ws» без игрока превращается в «w»
    await user.selectOptions(screen.getByLabelText('Игрок'), '');
    await waitFor(() => expect(useSettings.getState().S.gres).toBe('w'));

    await user.click(screen.getByRole('button', { name: 'Все игры клуба' }));
    expect(screen.queryByLabelText('Моя роль')).toBeNull();
    expect(useSettings.getState().S).toMatchObject({ gall: true, gres: '', gpl: '', gr: '0' });
    expect(screen.getByText(nGames(gold(5686, { gall: true }).length))).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Итог'), 'm');
    expect(cardIds()).toEqual(gold(5686, { gall: true, gres: 'm' }).slice(0, 40));
  });

  it('игрок только с fiim', async () => {
    const k = golden<In>('games').find((c) => typeof c.input.me === 'string')!.input.me;
    history.replaceState(null, '', '/#games-' + code(fixture(), k));
    render(<App />);
    await screen.findByRole('button', { name: 'Игры игрока' });
    const ids = gold(k);
    expect(cardIds()).toEqual(ids.slice(0, 40));
    expect(document.querySelectorAll('.gc .st.me')).toHaveLength(40);
  });

  it('украинский', async () => {
    history.replaceState(null, '', '/#games-p5686');
    render(<App />);
    await screen.findByRole('button', { name: 'Игры игрока' });
    await act(() => setLang('uk'));
    expect(screen.getByRole('button', { name: 'Ігри гравця' })).toBeInTheDocument();
    expect(screen.getByText(`${gold(5686).length} ігор`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Показати ще 40' })).toBeInTheDocument();
    await act(() => setLang('ru'));
  });
});
