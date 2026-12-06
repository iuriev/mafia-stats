// Подписи и значения рекордов и ачивок — общие для «Клуба» (рекорды клуба) и «Обзора» (личные).
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { fd } from '../lib/format';
import type { AchKey, RecKey, RecVal } from '../lib/stats/records';

export const REC_LABEL: Record<RecKey, string> = {
  winStreak: 'Серия побед подряд',
  sherStreak: 'Серия побед шерифом',
  donStreak: 'Серия побед доном',
  perfect: 'Идеальный вечер',
  weekStreak: 'Недель подряд без пропуска',
};

export function recValue(t: TFunction, k: RecKey, v: number): string {
  switch (k) {
    case 'perfect':
      return t('{{count}} раз', { count: v });
    case 'weekStreak':
      return t('{{count}} недель', { count: v });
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

/** Дата рекорда, у серий — «первая – последняя игра»; каждая дата открывает свою игру. */
export function RecDates({ r, open, cls }: { r: RecVal; open: (id: string) => void; cls?: string | undefined }) {
  const { t } = useTranslation();
  const one = (id: string, date: string) => (
    <button type="button" className={cls} title={t('Открыть игру')} onClick={() => open(id)}>
      {fd(date)}
    </button>
  );
  if (!r.from || r.from.id === r.id) return one(r.id, r.date);
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {one(r.from.id, r.from.date)} – {one(r.id, r.date)}
    </span>
  );
}
