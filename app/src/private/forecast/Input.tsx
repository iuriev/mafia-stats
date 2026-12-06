// «Кто сегодня играет»: ввод списка (автоувеличение высоты, сохраняется в S.fq), игр за вечер, «Кого я узнал».
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../components/Panel';
import { gamesOf, isF, name } from '../../lib/players';
import type { NickCtx } from '../../lib/types';
import { setS, useS } from '../../stores/settings';
import type { Line } from '../lib/forecast';
import { FcPicker } from './Picker';
import css from './Forecast.module.css';

const GAMES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
const grow = (t: HTMLTextAreaElement) => {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 2 + 'px';
};

interface Props {
  ctx: NickCtx;
  rows: Line[];
  known: number;
  onGo: () => void;
  onClear: () => void;
  onPick: (q: string, v: string) => void;
  /** Принять текущий текст списка (смена числа игр перерисовывает прогноз, как в старом коде). */
  onTake: () => void;
}

export function FcInput({ ctx, rows, known, onGo, onClear, onPick, onTake }: Props) {
  const { t } = useTranslation();
  const fq = useS('fq');
  const fgn = useS('fgn');
  const ta = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (ta.current) grow(ta.current);
  }, [fq]);

  const ph = `${t('Вставь список игроков — по одному в строке или через запятую.')}\n${t('Номера, точки и лишние пробелы уберу сам.')}\n\n1. KHARKIV\n2. Sarmat\n3. Білка…`;
  return (
    <Panel title={t('Кто сегодня играет')} className="full">
      <div className={css['fc-in']}>
        <div>
          <textarea
            id="fq"
            ref={ta}
            spellCheck={false}
            placeholder={ph}
            value={fq}
            onChange={(e) => setS({ fq: e.target.value })}
            aria-label={t('Кто сегодня играет')}
          />
          <div className={css['fc-ctl']}>
            <button className="btn" id="fgo" type="button" onClick={onGo}>
              {t('Составить прогноз')}
            </button>
            <label htmlFor="fgn">
              {t('Игр за вечер')}{' '}
              <select
                id="fgn"
                value={fgn}
                onChange={(e) => {
                  setS({ fgn: +e.target.value });
                  onTake();
                }}
              >
                {GAMES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn ghost sm" id="fclr" type="button" onClick={onClear}>
              {t('Очистить')}
            </button>
          </div>
          <p className="mut" style={{ fontSize: 13, margin: '8px 0 0' }}>
            {t('Список запоминается в этом браузере — при следующем заходе он будет на месте. Чтобы ввести новый состав, нажми «Очистить».')}
          </p>
        </div>
        <div>
          <h3 style={{ margin: '0 0 10px' }}>
            {t('Кого я узнал')}{' '}
            {rows.length > 0 && (
              <span className="mut" style={{ fontWeight: 600 }}>
                · {t('{{a}} из {{b}}', { a: known, b: rows.length })}
              </span>
            )}
          </h3>
          {rows.length ? (
            <>
              <Recognized ctx={ctx} rows={rows} onPick={onPick} />
              <p className="mut" style={{ fontSize: 13, margin: '12px 0 0' }}>
                {t('Если я ошибся — нажми на игрока и начни вписывать его ник, я запомню выбор. «Проверь» — нашёл похожего, но не уверен.')}
              </p>
            </>
          ) : (
            <div className="empty">{t('Здесь появятся игроки из списка с найденными профилями.')}</div>
          )}
        </div>
      </div>
    </Panel>
  );
}

const ST: Record<string, [string, string]> = {
  dup: ['no', 'повтор'],
  ok: ['ok', 'узнал'],
  mb: ['mb', 'проверь'],
  new: ['mb', 'новичок'],
  no: ['no', 'не нашёл'],
};

/** Строки списка: что ввели → кнопка с найденным игроком (открывает поповер) → отметка. */
function Recognized({ ctx, rows, onPick }: { ctx: NickCtx; rows: Line[]; onPick: (q: string, v: string) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<{ q: string; el: HTMLElement } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const focusBtn = (q: string) => setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-fpb="${CSS.escape(q)}"]`)?.focus(), 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: focusBtn читает только ref box; с ним close менялся бы каждый рендер (Picker следит за onClose)
  const close = useCallback((back?: boolean) => {
    setOpen((o) => {
      if (o && back) focusBtn(o.q);
      return null;
    });
  }, []);
  return (
    <div className={css.fcm} ref={box}>
      {rows.map((r) => {
        const [cls, lab] = ST[r.dup ? 'dup' : r.st]!;
        return (
          <div key={r.q} style={{ display: 'contents' }}>
            <span className={css.q} title={r.q}>
              {r.q}
            </span>
            <button
              type="button"
              className={css.fpb + (r.k == null ? ' ' + css.none : '')}
              data-fpb={r.q}
              aria-haspopup="listbox"
              aria-expanded={open?.q === r.q}
              aria-label={t('Игрок для «{{q}}»: изменить', { q: r.q })}
              onClick={(e) => (open?.q === r.q ? setOpen(null) : setOpen({ q: r.q, el: e.currentTarget }))}
            >
              <span>
                {r.k != null ? (
                  <>
                    {name(ctx.D, r.k)}
                    {isF(r.k) && (
                      <>
                        {' '}
                        <span className="src">fiim</span>
                      </>
                    )}{' '}
                    <span className="mut">· {gamesOf(ctx, r.k)}</span>
                  </>
                ) : (
                  t('— новичок / нет в базе')
                )}
              </span>
              <span className="caret" aria-hidden="true"></span>
            </button>
            <span className={css.fst + ' ' + css[cls]} data-fst={cls}>
              {t(lab)}
            </span>
          </div>
        );
      })}
      {open && (
        <FcPicker
          ctx={ctx}
          q={open.q}
          anchor={open.el}
          onClose={close}
          onPick={(v) => {
            const q = open.q;
            setOpen(null);
            onPick(q, v);
            focusBtn(q);
          }}
        />
      )}
    </div>
  );
}
