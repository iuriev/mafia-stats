// Подписи и значения рекордов и ачивок — общие для «Клуба» (рекорды клуба) и «Обзора» (личные).
import type { TFunction } from 'i18next';
import type { AchKey, RecKey } from '../lib/stats/records';

export const REC_LABEL: Record<RecKey, string> = {
  winStreak: 'Серия побед подряд',
  sherStreak: 'Серия побед шерифом',
  donStreak: 'Серия побед доном',
  perfect: 'Идеальный вечер',
  eveStreak: 'Вечеров подряд без пропуска',
  fkEve: 'Убит первым за вечер',
};
/** Шуточные антирекорды. */
export const ANTI: ReadonlySet<RecKey> = new Set(['fkEve']);

export function recValue(t: TFunction, k: RecKey, v: number): string {
  switch (k) {
    case 'fkEve':
      return t('{{count}} раз', { count: v });
    case 'eveStreak':
      return t('{{count}} вечеров', { count: v });
    default:
      return t('{{count}} игр', { count: v });
  }
}

export const ACH_LABEL: Record<AchKey, string> = {
  games: 'Игр сыграно',
  sherW: 'Побед шерифом',
  donW: 'Побед доном',
  winStreak: 'Серия побед',
  perfect: 'Идеальный вечер',
};
