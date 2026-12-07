// Подписи и значения рекордов — без React: их берут «Клуб», «Обзор», «Карточка вечера» и сборка картинок вечера.
import type { TFunction } from 'i18next';
import type { RecKey } from './records';

/** Перевод i18next (в интерфейсе — useTranslation, при сборке картинок — свой экземпляр). */
export type Tr = TFunction;

export const REC_LABEL: Record<RecKey, string> = {
  winStreak: 'Серия побед подряд',
  sherStreak: 'Серия побед шерифом',
  donStreak: 'Серия побед доном',
  perfect: 'Идеальный вечер',
  weekStreak: 'Недель подряд без пропуска',
};

export function recValue(t: Tr, k: RecKey, v: number): string {
  switch (k) {
    case 'perfect':
      return t('{{count}} раз', { count: v });
    case 'weekStreak':
      return t('{{count}} недель', { count: v });
    default:
      return t('{{count}} игр', { count: v });
  }
}
