// Выбор игрока сайта: выпадающий список (PlayerSelect) и «Поделиться»; выбор меняет игрока для всех вкладок.
import { useTranslation } from 'react-i18next';
import { navigate, useRoute } from '../hooks/useRoute';
import { code } from '../lib/players';
import { buildHash, parseHash, tabForPlayerSwitch } from '../lib/route';
import type { PlayerKey } from '../lib/types';
import { useData } from '../stores/data';
import { setS } from '../stores/settings';
import { useUi } from '../stores/ui';
import { PlayerSelect } from './PlayerSelect';
import { ShareButton } from './ShareButton';

export function PlayerPicker() {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const { me } = useRoute();
  const change = (k: PlayerKey) => {
    if (!ctx) return;
    setS({ me: k, vsel: null, vcmp: '', pl: null, cp: null, gpl: '', glim: 40 });
    const { tab, arg } = tabForPlayerSwitch(parseHash(location.hash));
    useUi.setState({ keepNav: useUi.getState().navOpen });
    navigate(buildHash(tab, arg, code(ctx.D, k)));
  };
  return (
    <div className="fgrp">
      <span className="flabel">{t('Игрок')}</span>
      <PlayerSelect value={me ?? null} onChange={change} ids />
      <ShareButton />
    </div>
  );
}
