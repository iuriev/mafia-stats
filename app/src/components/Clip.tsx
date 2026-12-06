// Сворачивание длинных таблиц и полос на мобильном (как mobEnhance в старом коде).
import { Children, useRef, useState, type ReactNode, type TableHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useIsMobile';

function MoreButton({ n, open, onClick }: { n: number; open: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="btn ghost sm more-b" onClick={onClick}>
      {open ? t('Свернуть') : `${t('Показать все')} (${n})`}
    </button>
  );
}

interface ClipTableProps extends TableHTMLAttributes<HTMLTableElement> {
  /** Число строк в tbody. */
  rows: number;
  /** Обёртка таблицы: .scroll (по умолчанию), .tw, другие классы (например 'scroll tbox') или без обёртки. */
  wrap?: 'scroll' | 'tw' | (string & {}) | null;
  /** Не сворачивать (например, когда в таблице идёт поиск). */
  expand?: boolean;
  children: ReactNode;
}

/** Таблица: на мобильном больше 15 строк — показываются 10 и кнопка «Показать все (N)». */
export function ClipTable({ rows, wrap = 'scroll', expand = false, className, children, ...rest }: ClipTableProps) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLTableElement>(null);
  const can = mobile && rows > 15;
  const clip = can && !open && !expand;
  const cls = [className, clip ? 'tclip' : ''].filter(Boolean).join(' ') || undefined;
  const table = (
    <table ref={ref} className={cls} {...rest}>
      {children}
    </table>
  );
  const toggle = () => {
    const willClip = open;
    setOpen(!open);
    if (willClip) ref.current?.closest('.pan')?.scrollIntoView({ block: 'start' });
  };
  return (
    <>
      {wrap ? <div className={wrap}>{table}</div> : table}
      {can && <MoreButton n={rows} open={open || expand} onClick={toggle} />}
    </>
  );
}

/** Полосы (.bars): на мобильном больше 10 — показываются 8 и кнопка. */
export function ClipBars({ className, children }: { className?: string; children: ReactNode }) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const n = Children.count(children);
  const can = mobile && n > 10;
  const toggle = () => {
    const willClip = open;
    setOpen(!open);
    if (willClip) ref.current?.closest('.pan')?.scrollIntoView({ block: 'start' });
  };
  return (
    <>
      <div ref={ref} className={['bars', className, can && !open ? 'clip' : ''].filter(Boolean).join(' ')}>
        {children}
      </div>
      {can && <MoreButton n={n} open={open} onClick={toggle} />}
    </>
  );
}
