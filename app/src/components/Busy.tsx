// Индикатор «Считаю…» для расчётов в воркере. Атрибут data-busy стоит сразу, пока идёт расчёт (по нему ждут
// замеры и скриншоты), а видимая плашка — только если расчёт дольше 150 мс. Плашка фиксированная в углу экрана:
// раскладка страницы не сдвигается.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import css from './Busy.module.css';

export const BUSY_DELAY = 150;

export function Busy({ on }: { on: boolean }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setTimeout(() => setShow(true), BUSY_DELAY);
    return () => {
      clearTimeout(id);
      setShow(false);
    };
  }, [on]);
  if (!on) return null;
  return (
    <div className={css.busy} data-busy role="status" aria-live="polite" hidden={!show}>
      {show && t('Считаю…')}
    </div>
  );
}
