// Поповер выбора игрока для строки списка (перенос fpOpen/fpItems/fpDraw/fpPick/fpClose из site/private.js):
// «новичок», похожие, все игроки; поиск по нику; ↑↓ Enter Esc; закрывается кликом снаружи, прокруткой, resize, сменой адреса.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { fcIndex, fcMatch, normNick } from '../../lib/nick';
import { code, initial, isF, name, roster } from '../../lib/players';
import type { NickCtx, PlayerKey } from '../../lib/types';
import { K } from '../lib/k';
import css from './Forecast.module.css';

interface Item {
  /** Значение для S.fpick: 'none' или код игрока. */
  v: string;
  k: PlayerKey | null;
  n: number | null;
  /** Заголовок группы перед пунктом. */
  h: string | null;
}

/** Пункты списка: без поиска — новичок, похожие (sc > 0.35), все игроки; с поиском — совпадения по нику. */
export function fpItems(ctx: NickCtx, q: string, text: string): Item[] {
  const t = text.trim().toLowerCase(),
    tn = normNick(t);
  const items: Item[] = [{ v: 'none', k: null, n: null, h: null }];
  const seen = new Set<PlayerKey>();
  const add = (k: PlayerKey, n: number, h: string | null) => {
    if (seen.has(k)) return;
    seen.add(k);
    items.push({ v: code(ctx.D, k), k, n, h });
  };
  if (!t) {
    fcMatch(ctx, q)
      .filter((x) => x.sc > 0.35)
      .forEach((x, i) => add(x.k, x.n, i === 0 ? K('Похожие') : null));
    let first = true;
    for (const [k, n] of roster(ctx).list)
      if (!seen.has(k)) {
        add(k, n, first ? K('Все игроки') : null);
        first = false;
      }
  } else
    fcIndex(ctx)
      .filter((e) => e.raw.includes(t) || (tn && e.nn.includes(tn)))
      .sort((a, b) => +b.raw.startsWith(t) - +a.raw.startsWith(t) || b.n - a.n)
      .forEach((e) => add(e.k, e.n, null));
  return items;
}

interface Props {
  ctx: NickCtx;
  /** Строка списка, для которой выбираем. */
  q: string;
  anchor: HTMLElement;
  onPick: (v: string) => void;
  /** Закрыть; focusBack — вернуть фокус на кнопку строки. */
  onClose: (focusBack?: boolean) => void;
}

export function FcPicker({ ctx, q, anchor, onPick, onClose }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [act, setAct] = useState(0);
  const el = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const items = useMemo(() => fpItems(ctx, q, text), [ctx, q, text]);
  const a = act >= items.length ? 0 : act;

  // Положение: под кнопкой, а если не влезает — над ней.
  useLayoutEffect(() => {
    const box = el.current;
    if (!box) return;
    const r = anchor.getBoundingClientRect(),
      w = box.offsetWidth,
      h = box.offsetHeight;
    const left = Math.min(Math.max(12, r.left), innerWidth - w - 12);
    let top = r.bottom + 6;
    if (top + Math.min(h, 440) > innerHeight - 8) top = Math.max(8, r.top - 6 - Math.min(h, 440));
    if (r.bottom + 6 + h > innerHeight - 8) top = Math.max(8, r.top - 6 - h);
    setPos({ left, top });
  }, [anchor]);

  useEffect(() => {
    setTimeout(() => inp.current?.focus(), 0);
    const down = (e: MouseEvent) => {
      const tg = e.target as Element;
      if (el.current && !el.current.contains(tg) && !tg.closest?.('[data-fpb]')) onClose();
    };
    const scroll = (e: Event) => {
      if (el.current && !el.current.contains(e.target as Node)) onClose();
    };
    // Ширина окна: экранная клавиатура на телефоне меняет только высоту — это не повод закрывать.
    const w0 = innerWidth;
    const resize = () => {
      if (innerWidth !== w0) onClose();
    };
    document.addEventListener('mousedown', down);
    window.addEventListener('resize', resize);
    // Прокрутку слушаем не сразу: запоздалое событие от прокрутки к кнопке (или от фокуса поля) закрыло бы поповер.
    const arm = setTimeout(() => document.addEventListener('scroll', scroll, true), 150);
    // Смена адреса (старый fpClose() в render()). Именно hashchange, а не стор адреса: канонизация адреса его не шлёт.
    const hash = () => onClose();
    window.addEventListener('hashchange', hash);
    return () => {
      clearTimeout(arm);
      document.removeEventListener('mousedown', down);
      document.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
      window.removeEventListener('hashchange', hash);
    };
  }, [onClose]);

  useEffect(() => {
    list.current?.querySelector('.act')?.scrollIntoView?.({ block: 'nearest' });
  }, [a]);

  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAct(Math.min(items.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAct(Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[a]) onPick(items[a].v);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose(true);
    }
  };

  return createPortal(
    <div className={css.fpop} role="dialog" aria-label={t('Выбор игрока для «{{q}}»', { q })} ref={el} style={pos ?? { left: -9999, top: 0 }}>
      <input
        ref={inp}
        type="search"
        placeholder={t('Начни вписывать ник')}
        aria-label={t('Найти игрока')}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAct(e.target.value.trim() ? 1 : 0);
        }}
        onKeyDown={key}
      />
      <div className={css.fl} role="listbox" ref={list}>
        {items.slice(0, 120).map((x, i) => (
          <FpItem key={x.v} x={x} i={i} act={i === a} ctx={ctx} onPick={() => onPick(x.v)} />
        ))}
        {items.length < 2 && text.trim() && (
          <div className="empty" style={{ padding: 10 }}>
            {t('Никого не нашлось — проверь ник или выбери «новичок»')}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function FpItem({ x, act, ctx, onPick }: { x: Item; i: number; act: boolean; ctx: NickCtx; onPick: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      {x.h && <div className={css.fh}>{t(x.h)}</div>}
      <button type="button" className={'wi' + (act ? ' act' : '')} role="option" aria-selected={act} onClick={onPick}>
        {x.k == null ? <span className="ava f">?</span> : <span className={'ava' + (isF(x.k) ? ' f' : '')}>{initial(ctx.D, x.k)}</span>}
        <span className="nm2">
          {x.k == null ? (
            t('— новичок / нет в базе')
          ) : (
            <>
              {name(ctx.D, x.k)}
              {isF(x.k) && (
                <>
                  {' '}
                  <span className="src">fiim</span>
                </>
              )}
            </>
          )}
        </span>
        <span className="c">{x.n != null ? t('{{count}} игр', { count: x.n }) : ''}</span>
      </button>
    </>
  );
}
