// Фильтры: источник, язык, период. На десктопе — в шапке, на мобильном — на странице «Настройки».
import { useTranslation } from 'react-i18next';
import { setLang, type Lang } from '../i18n';
import { srcSet, srcValue } from '../lib/select';
import { SRC_NAME } from '../lib/format';
import { type Src, SRCS } from '../lib/types';
import { setS, useS } from '../stores/settings';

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

/** Источники — несколько сразу: каждая кнопка включает и выключает свой источник; последний выключить нельзя. */
export function SourceSeg() {
  const { t } = useTranslation();
  const set = srcSet(useS('src'));
  const toggle = (v: Src) => {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    if (next.size) setS({ src: srcValue(next), glim: 40 });
  };
  return (
    <div className="fgrp fset">
      <span className="flabel">{t('Источник')}</span>
      <fieldset className="seg" id="srcSeg" aria-label={t('Источник данных')} title={t('Можно выбрать несколько')}>
        {SRCS.map((v) => (
          <button
            key={v}
            type="button"
            data-v={v}
            aria-pressed={set.has(v)}
            disabled={set.has(v) && set.size === 1}
            className={set.has(v) ? 'on' : undefined}
            onClick={() => toggle(v)}
          >
            {SRC_NAME[v]}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

export function LangSeg() {
  const { t, i18n } = useTranslation();
  const cur = (i18n.language === 'uk' ? 'uk' : 'ru') as Lang;
  return (
    <div className="fgrp fset">
      <span className="flabel">{t('Язык')}</span>
      <fieldset className="seg" id="langSeg" aria-label={t('Язык интерфейса')} data-notr>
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
      </fieldset>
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
      <span>{src === 'all' ? t('Всё') : [...srcSet(src)].map((x) => SRC_NAME[x]).join(' + ')}</span> · <span>{pl ? t(pl) : per}</span> ·{' '}
      <span data-notr>{i18n.language === 'uk' ? 'UA' : 'RU'}</span>
    </small>
  );
}
