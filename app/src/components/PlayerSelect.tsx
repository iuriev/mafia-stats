// Выпадающий список игроков: кнопка с аватаром, ником и «N игр всего», по клику — поповер с поиском
// (↑↓ Enter Esc, клик снаружи закрывает). Общий для выбора игрока сайта (PlayerPicker) и «Сравнения».
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { whoHits } from '../lib/nick';
import { code, initial, isF, name } from '../lib/players';
import { rosterBy } from '../lib/select';
import type { PlayerKey } from '../lib/types';
import { useData } from '../stores/data';
import { useS } from '../stores/settings';

export interface PlayerSelectProps {
  /** Выбранный игрок; null — ещё не выбран (на кнопке — placeholder). */
  value: PlayerKey | null;
  onChange: (k: PlayerKey) => void;
  /** Игрок, которого нет в списке (например, на другой стороне сравнения). */
  exclude?: PlayerKey | null;
  /** Без запроса показать этих игроков первыми (остальные — по числу игр). */
  first?: PlayerKey[] | undefined;
  /** Подпись подвала без запроса при first (по умолчанию «… игроков · по числу игр»). */
  firstFoot?: string;
  /** Подпись списка; у кнопки — «подпись: ник». Без неё имя кнопки — её текст (ник и «N игр всего»). */
  label?: string | undefined;
  /** Текст на кнопке, пока игрок не выбран. */
  placeholder?: ReactNode;
  className?: string | undefined;
  /** Своё содержимое кнопки вместо аватара, ника и «N игр всего» (карточки «Сравнения»). */
  children?: ReactNode;
  /** Класс кнопки вместо общего who-btn и data-* для неё. */
  btnClassName?: string | undefined;
  btnData?: Record<`data-${string}`, string> | undefined;
  /** id элементов как у старого выбора игрока (#whoBox, #whoBtn…): только у выбора игрока сайта. */
  ids?: boolean;
}

export function PlayerSelect({
  value,
  onChange,
  exclude = null,
  first,
  firstFoot,
  label,
  placeholder = '—',
  className,
  children,
  btnClassName,
  btnData,
  ids = false,
}: PlayerSelectProps) {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  // игроки и число игр — по фильтрам «Источник» и «Период», как и вся статистика
  const src = useS('src');
  const per = useS('per');
  const L = useMemo(() => (ctx ? rosterBy(ctx, { src, per }) : []), [ctx, src, per]);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [act, setAct] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();
  const id = (s: string) => (ids ? s : undefined);
  const lid = ids ? 'whoList' : uid;

  const qq = q.trim().toLowerCase();
  const all = useMemo(() => {
    const ex = exclude == null ? L : L.filter(([k]) => k !== exclude);
    if (!first?.length) return ex;
    const top = new Set(first);
    return [...ex.filter(([k]) => top.has(k)).sort((a, b) => first.indexOf(a[0]) - first.indexOf(b[0])), ...ex.filter(([k]) => !top.has(k))];
  }, [L, exclude, first]);
  const hits = useMemo(() => (ctx && qq ? whoHits(ctx, qq, L).filter(([k]) => k !== exclude) : all), [ctx, qq, all, exclude, L]);
  const items = hits.slice(0, 80);
  const a = act >= items.length ? 0 : act;

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  useEffect(() => {
    if (open) setTimeout(() => inp.current?.focus(), 0);
  }, [open]);
  useEffect(() => {
    list.current?.querySelector('.act')?.scrollIntoView?.({ block: 'nearest' });
  }, [a]);

  const show = () => {
    setQ('');
    setAct(0);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const pick = (i: number) => {
    const it = items[i];
    if (!it) return;
    close();
    if (it[0] !== value) onChange(it[0]);
    btn.current?.focus();
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAct(Math.min(items.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAct(Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(a);
    } else if (e.key === 'Escape') {
      close();
      btn.current?.focus();
    }
  };

  const D = ctx?.D;
  const nm = (k: PlayerKey) => (D ? name(D, k) : '');
  return (
    <div className={'who' + (className ? ' ' + className : '')} id={id('whoBox')} ref={box}>
      <button
        type="button"
        className={btnClassName ?? 'who-btn'}
        {...btnData}
        id={id('whoBtn')}
        ref={btn}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? lid : undefined}
        aria-label={label && value != null ? `${label}: ${nm(value)}` : label}
        onClick={() => (open ? close() : show())}
      >
        {children ?? (
          <>
            {(value != null || ids) && (
              <span className={'ava' + (value != null && isF(value) ? ' f' : '')} id={id('whoAva')}>
                {D && value != null ? initial(D, value) : ''}
              </span>
            )}
            <span className="who-txt">
              <b id={id('whoName')} data-notr={value != null ? '' : undefined}>
                {value != null ? nm(value) : placeholder}
              </b>
              <small id={id('whoMeta')}>
                {ctx && value != null
                  ? t('{{count}} игр всего', { count: L.find(([x]) => x === value)?.[1] ?? 0 }) + (isF(value) ? ' · ' + t('только fiim') : '')
                  : ''}
              </small>
            </span>
          </>
        )}
        <span className="caret" aria-hidden="true"></span>
      </button>
      {open && (
        <div className="pop" id={id('whoPop')}>
          <input
            type="search"
            id={id('whoQ')}
            ref={inp}
            placeholder={t('Найти игрока')}
            aria-label={t('Найти игрока')}
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAct(0);
            }}
            onKeyDown={key}
          />
          <div className="who-list" id={lid} role="listbox" aria-label={label} ref={list}>
            {items.length ? (
              items.map(([k, n], i) => (
                <button
                  key={String(k)}
                  type="button"
                  className={'wi' + (i === a ? ' act' : '') + (k === value ? ' cur' : '')}
                  role="option"
                  aria-selected={k === value}
                  data-code={D ? code(D, k) : undefined}
                  onClick={() => pick(i)}
                >
                  <span className={'ava' + (isF(k) ? ' f' : '')}>{D ? initial(D, k) : ''}</span>
                  <span className="nm2">
                    <span data-notr>{nm(k)}</span>
                    {isF(k) && (
                      <>
                        {' '}
                        <span className="src">fiim</span>
                      </>
                    )}
                  </span>
                  <span className="c">{t('{{count}} игр', { count: n })}</span>
                </button>
              ))
            ) : (
              <div className="empty" style={{ padding: 10 }}>
                {t('Никого не нашлось')}
              </div>
            )}
          </div>
          <div className="pop-foot" id={id('whoFoot')}>
            {qq ? `${t('Найдено:')} ${hits.length}` : `${all.length} ${first?.length && firstFoot ? firstFoot : t('игроков · по числу игр')}`}
          </div>
        </div>
      )}
    </div>
  );
}
