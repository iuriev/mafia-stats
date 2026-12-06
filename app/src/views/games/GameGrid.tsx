// Сетка карточек игр. До VIRT_MIN карточек — все в DOM, как раньше (Ctrl+F находит любую, печать целиком).
// Больше (переход к старой игре поднимает лимит до сотен, «Показать ещё» до всех 1500) — рисуются только ряды
// у окна: @tanstack/react-virtual, прокрутка окна страницы, высота рядов измеряется. Ряд — та же сетка .gcards,
// число колонок считается по её правилу repeat(auto-fill,minmax(290px,1fr)) с gap 14px.
import { useWindowVirtualizer, type Virtualizer } from '@tanstack/react-virtual';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Game, MyGame, PlayerKey, RawData } from '../../lib/types';
import { GameCard } from './GameCard';
import css from './Games.module.css';

/** С какого числа карточек сетка виртуализируется. */
export const VIRT_MIN = 200;
const CARD_MIN = 290;
const GAP = 14;

/** Колонки сетки auto-fill при ширине w (как считает браузер). */
export const colsFor = (w: number): number => Math.max(1, Math.floor((w + GAP) / (CARD_MIN + GAP)));

interface Props {
  games: (Game | MyGame)[];
  me: PlayerKey;
  D: Pick<RawData, 'PL'>;
  /** id игры, к которой прокрутить и обвести (переход из другого раздела). */
  focus: string | null;
}

export function GameGrid({ games, me, D, focus }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const big = games.length > VIRT_MIN;
  // Высота ряда (карточка + gap) и колонки обычной сетки — для перехода порога при «Показать ещё»: первая
  // отрисовка окна получает ту же высоту страницы, и прокрутка не сбрасывается.
  const seed = useRef<Seed>({ rowH: 0, cols: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (big || !el || !games.length) return;
    const cols = colsFor(el.clientWidth);
    // Средняя высота ряда: внизу списка (где нажимают «Показать ещё») сумма оценок совпадает с настоящей.
    seed.current = { rowH: (el.offsetHeight + GAP) / Math.ceil(games.length / cols), cols };
  });

  const card = (g: Game | MyGame, i: number) => <GameCard key={g.id} g={g} me={me} D={D} hl={g.id === focus} pos={i + 1} size={games.length} />;

  // Прокрутка к игре — один раз на переход: смена режима (порог при «Показать ещё», фильтр) не тянет страницу обратно.
  const done = useRef<string | null>(null);
  // Обычная сетка: как раньше.
  useEffect(() => {
    if (big || !focus || done.current === focus) return;
    done.current = focus;
    document.getElementById('g-' + focus)?.scrollIntoView({ block: 'center' });
  }, [big, focus]);

  if (!big) {
    return (
      <div ref={ref} className={css.gcards} role="feed" aria-busy="false">
        {games.map(card)}
      </div>
    );
  }
  return <Windowed games={games} card={card} focus={focus} seed={seed.current} done={done} />;
}

interface Seed {
  rowH: number;
  cols: number;
}

function Windowed({
  games,
  card,
  focus,
  seed,
  done,
}: {
  games: (Game | MyGame)[];
  card: (g: Game | MyGame, i: number) => ReactNode;
  focus: string | null;
  seed: Seed;
  done: { current: string | null };
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Колонки и отступ списка от верха документа; null — ещё не измерены (до этого рядов нет).
  const [box, setBox] = useState<{ cols: number; top: number } | null>(null);
  const measureBox = () => {
    const el = ref.current;
    if (!el) return;
    const cols = colsFor(el.clientWidth);
    const top = el.getBoundingClientRect().top + window.scrollY;
    setBox((b) => (b && b.cols === cols && Math.abs(b.top - top) < 0.5 ? b : { cols, top }));
  };
  // Отступ может сдвинуться (перенос строки фильтров, шрифты) — сверяется после каждой отрисовки.
  useLayoutEffect(measureBox);
  // biome-ignore lint/correctness/useExhaustiveDependencies: подписка один раз; measureBox читает только ref и setBox
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !ref.current) return;
    const ro = new ResizeObserver(() => measureBox());
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const cols = box?.cols ?? 1;
  const rows = Math.ceil(games.length / cols);
  // Оценка высоты ряда для ещё не измеренных: средняя из обычной сетки, иначе — первый измеренный ряд.
  const est = useRef({ h: seed.rowH, fixed: seed.rowH > 0 });
  if (!est.current.h) est.current.h = cols > 1 ? 407 : 378;
  const v = useWindowVirtualizer<HTMLDivElement>({
    count: box ? rows : 0,
    estimateSize: () => est.current.h,
    overscan: 2,
    scrollMargin: box?.top ?? 0,
    getItemKey: (i) => games[i * cols]!.id + '/' + cols,
    // Без средней из обычной сетки оценку задаёт первый измеренный ряд (не последний — у него нет gap).
    // Потом она не меняется: иначе сдвинулись бы все ещё не измеренные ряды выше окна.
    // Нулевая высота (скрытая страница, jsdom) — оценка: иначе все ряды «влезли» бы в окно разом.
    // Высота дробная, без округления (как у штатного measureElement): иначе ряды ниже съезжают на доли пикселя.
    measureElement: (el, entry, inst) => {
      const h = entry?.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height;
      if (!(h > 0)) return est.current.h;
      if (!est.current.fixed && Number(el.getAttribute('data-index')) < inst.options.count - 1) est.current = { h, fixed: true };
      return h;
    },
  });

  useFocus(v, games, cols, !!box, focus, done);

  return (
    <div
      ref={ref}
      role="feed"
      aria-busy="false"
      style={{ position: 'relative', height: box ? v.getTotalSize() : Math.ceil(games.length / (seed.cols || 1)) * est.current.h }}
    >
      {v.getVirtualItems().map((r) => (
        <div
          key={r.key}
          data-index={r.index}
          ref={v.measureElement}
          className={css.gcards}
          style={{ position: 'absolute', top: r.start - v.options.scrollMargin, left: 0, width: '100%', paddingBottom: r.index < rows - 1 ? GAP : 0 }}
        >
          {games.slice(r.index * cols, r.index * cols + cols).map((g, j) => card(g, r.index * cols + j))}
        </div>
      ))}
    </div>
  );
}

/** Прокрутка к карточке focus, даже если её ряд ещё не нарисован. */
function useFocus(
  v: Virtualizer<Window, HTMLDivElement>,
  games: (Game | MyGame)[],
  cols: number,
  ready: boolean,
  focus: string | null,
  done: { current: string | null },
) {
  useEffect(() => {
    if (!ready || !focus || done.current === focus) return;
    done.current = focus;
    const i = games.findIndex((g) => g.id === focus);
    if (i < 0) return;
    v.scrollToIndex(Math.floor(i / cols), { align: 'center' });
    // После измерения соседних рядов — точная доводка по самой карточке.
    let n = 0;
    const tick = () => {
      const el = document.getElementById('g-' + focus);
      if (el) el.scrollIntoView({ block: 'center' });
      else if (++n < 30) requestAnimationFrame(tick);
    };
    requestAnimationFrame(() => requestAnimationFrame(tick));
  }, [ready, focus, games, cols, v, done]);
}
