// Выбор игрока: кнопка с аватаром и поповер поиска (↑↓ Enter Esc, клик снаружи закрывает).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, useRoute } from '../hooks/useRoute';
import { whoHits } from '../lib/nick';
import { code, gamesOf, initial, isF, name, roster } from '../lib/players';
import { buildHash, parseHash, tabForPlayerSwitch } from '../lib/route';
import type { PlayerKey } from '../lib/types';
import { useData } from '../stores/data';
import { setS } from '../stores/settings';
import { useUi } from '../stores/ui';
import { ShareButton } from './ShareButton';

export function PlayerPicker() {
  const { t } = useTranslation();
  const ctx = useData((s) => s.ctx);
  const { me } = useRoute();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [act, setAct] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const qq = q.trim().toLowerCase();
  const all = useMemo(() => (ctx ? roster(ctx).list : []), [ctx]);
  const hits = useMemo(() => (ctx && qq ? whoHits(ctx, qq) : all), [ctx, qq, all]);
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
    if (!it || !ctx) return;
    const k = it[0];
    close();
    if (k !== me) {
      setS({ me: k, vsel: null, vcmp: '', pl: null, cp: null, gpl: '', glim: 40 });
      const { tab, arg } = tabForPlayerSwitch(parseHash(location.hash));
      useUi.setState({ keepNav: useUi.getState().navOpen });
      navigate(buildHash(tab, arg, code(ctx.D, k)));
    }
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
  const label = (k: PlayerKey) => (D ? name(D, k) : '');
  return (
    <div className="fgrp">
      <span className="flabel">{t('Игрок')}</span>
      <div className="who" id="whoBox" ref={box}>
        <button type="button" className="who-btn" id="whoBtn" ref={btn} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close() : show())}>
          <span className={'ava' + (me != null && isF(me) ? ' f' : '')} id="whoAva">
            {D && me != null ? initial(D, me) : ''}
          </span>
          <span className="who-txt">
            <b id="whoName" data-notr>
              {me != null ? label(me) : '—'}
            </b>
            <small id="whoMeta">
              {ctx && me != null ? t('{{count}} игр всего', { count: gamesOf(ctx, me) }) + (isF(me) ? ' · ' + t('только fiim') : '') : ''}
            </small>
          </span>
          <span className="caret" aria-hidden="true"></span>
        </button>
        {open && (
          <div className="pop" id="whoPop">
            <input
              type="search"
              id="whoQ"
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
            <div className="who-list" id="whoList" role="listbox" ref={list}>
              {items.length ? (
                items.map(([k, n], i) => (
                  <button
                    key={String(k)}
                    type="button"
                    className={'wi' + (i === a ? ' act' : '') + (k === me ? ' cur' : '')}
                    role="option"
                    aria-selected={k === me}
                    onClick={() => pick(i)}
                  >
                    <span className={'ava' + (isF(k) ? ' f' : '')}>{D ? initial(D, k) : ''}</span>
                    <span className="nm2">
                      <span data-notr>{label(k)}</span>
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
            <div className="pop-foot" id="whoFoot">
              {qq ? `${t('Найдено:')} ${hits.length}` : `${all.length} ${t('игроков · по числу игр')}`}
            </div>
          </div>
        )}
      </div>
      <ShareButton />
    </div>
  );
}
