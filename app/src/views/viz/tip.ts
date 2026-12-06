// Подсказка точки/кружка партнёра (старый tip()).
import type { TFunction } from 'i18next';
import { pct } from '../../lib/format';
import { name } from '../../lib/players';
import type { Partner } from '../../lib/stats/viz';
import type { RawData } from '../../lib/types';

export const partnerTip = (t: TFunction, D: RawData, o: Partner): string =>
  `${name(D, o.k)}: ${t('{{count}} игр вместе за столом', { count: o.n })} · ${t('в одной команде мои победы {{w}}/{{n}} ({{p}})', { w: o.sw, n: o.sn, p: pct(o.sw, o.sn) })} · ${t('против него {{w}}/{{n}} ({{p}})', { w: o.ow, n: o.on, p: pct(o.ow, o.on) })}`;
