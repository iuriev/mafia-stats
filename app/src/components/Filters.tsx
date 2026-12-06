// Фильтры: источник, язык, период. На десктопе — в шапке, на мобильном — на странице «Настройки».
import { useTranslation } from 'react-i18next';
import { setLang, type Lang } from '../i18n';
import type { SrcFilter } from '../lib/types';
import { setS, useS } from '../stores/settings';

const SRC: [SrcFilter, string][] = [
  ['all', 'Всё'],
  ['i', 'imafia'],
  ['f', 'fiim'],
];
/** Подписи периодов (русский — ключ перевода; годы не переводятся). */
export const PERIODS: [string, string][] = [
  ['all', 'За всё время'],
  ['2026', '2026'],
  ['2025', '2025'],
  ['2024', '2024'],
  ['d90', 'Последние 3 месяца'],
  ['d365', 'Последние 12 месяцев'],
];
const tr = (t: (k: string) => string, s: string) => (/[А-Яа-яЁё]/.test(s) ? t(s) : s);

export function SourceSeg() {
  const { t } = useTranslation();
  const src = useS('src');
  return (
    <div className="fgrp fset">
      <span className="flabel">{t('Источник')}</span>
      <div className="seg" id="srcSeg" role="group" aria-label={t('Источник данных')}>
        {SRC.map(([v, l]) => (
          <button key={v} type="button" data-v={v} className={src === v ? 'on' : undefined} onClick={() => setS({ src: v, glim: 40 })}>
            {tr(t, l)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LangSeg() {
  const { t, i18n } = useTranslation();
  const cur = (i18n.language === 'uk' ? 'uk' : 'ru') as Lang;
  return (
    <div className="fgrp fset">
      <span className="flabel">{t('Язык')}</span>
      <div className="seg" id="langSeg" role="group" aria-label={t('Язык интерфейса')} data-notr>
        {(
          [
            ['ru', 'Рус'],
            ['uk', 'Укр'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" data-v={v} className={cur === v ? 'on' : undefined} onClick={() => void setLang(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PeriodSelect() {
  const { t } = useTranslation();
  const per = useS('per');
  const known = PERIODS.some(([v]) => v === per);
  return (
    <div className="fgrp fset">
      <label className="flabel" htmlFor="per">
        {t('Период')}
      </label>
      <select id="per" value={per} onChange={(e) => setS({ per: e.target.value, glim: 40 })}>
        {PERIODS.map(([v, l]) => (
          <option key={v} value={v}>
            {tr(t, l)}
          </option>
        ))}
        {!known && <option value={per}>{per}</option>}
      </select>
    </div>
  );
}

/** Три группы фильтров (без выбора игрока). */
export function FilterGroups() {
  return (
    <>
      <SourceSeg />
      <LangSeg />
      <PeriodSelect />
    </>
  );
}

/** Краткая строка фильтров под «Настройками» в меню: «Всё · За всё время · RU». */
export function FilterSummary() {
  const { t, i18n } = useTranslation();
  const src = useS('src');
  const per = useS('per');
  const pl = PERIODS.find(([v]) => v === per && !/^\d{4}$/.test(v))?.[1];
  return (
    <small id="navSet">
      <span>{src === 'all' ? t('Всё') : src === 'i' ? 'imafia' : 'fiim'}</span> · <span>{pl ? t(pl) : per}</span> ·{' '}
      <span data-notr>{i18n.language === 'uk' ? 'UA' : 'RU'}</span>
    </small>
  );
}
