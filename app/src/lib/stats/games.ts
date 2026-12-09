// «Игры»: список игр игрока или клуба по фильтрам роль/итог/игрок (перенос games() из site/index.html).
import { team } from '../format';
import { isGuest } from '../players';
import type { Game, MyGame, PlayerKey, Selection } from '../types';

export interface GamesFilter {
  /** Все игры клуба (S.gall). */
  gall: boolean;
  /** Моя роль: '0' любая или '1'–'4' (S.gr). */
  gr: string;
  /** Итог (S.gres): '', w, l, ws, wo, ls, lo; для клуба '', c, m. */
  gres: string;
  /** Игрок (S.gpl) — String(ключ) или ''. */
  gpl: string;
}

/** Допустимый итог при этих фильтрах (старый games() правил S.gres прямо при отрисовке). */
export function normGres(f: GamesFilter): string {
  let g = f.gres;
  if (f.gall && !['', 'c', 'm'].includes(g)) g = '';
  if (!f.gall && !['', 'w', 'l', 'ws', 'wo', 'ls', 'lo'].includes(g)) g = '';
  if (!f.gall && !f.gpl && g.length > 1) g = g[0]!;
  return g;
}

/** Игры под фильтры, от новых к старым. gres — уже нормализованный. */
export function gamesList(sel: Selection, f: GamesFilter): (Game | MyGame)[] {
  const { A, M } = sel;
  const gres = normGres(f);
  if (f.gall) return A.filter((g) => (!gres || g.win === (gres === 'c' ? 1 : 2)) && (!f.gpl || g.seats.some((s) => String(s.k) === f.gpl))).reverse();
  const rel = (g: MyGame) => {
    if (!f.gpl) return true;
    const o = g.seats.find((s) => String(s.k) === f.gpl);
    if (!o) return false;
    if (gres[1] === 's') return team(o.r) === team(g.role);
    if (gres[1] === 'o') return team(o.r) !== team(g.role);
    return true;
  };
  return M.filter((g) => (f.gr === '0' || String(g.role) === f.gr) && (!gres || (gres[0] === 'w') === g.won) && rel(g)).reverse();
}

/** Игроки для выбора: все за столами выборки (кроме меня, если это мои игры), по имени. */
export function gamePlayers(sel: Selection, all: boolean, me: PlayerKey, nameOf: (k: PlayerKey) => string): PlayerKey[] {
  const ks = [...new Set((all ? sel.A : sel.M).flatMap((g) => g.seats.map((s) => s.k)))].filter((x) => (all || x !== me) && !isGuest(x));
  return ks.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

/** Варианты итога: [значение, русская подпись]. */
export function resultOptions(all: boolean, gpl: string): [string, string][] {
  if (all)
    return [
      ['', 'Любой итог'],
      ['c', 'Победа города'],
      ['m', 'Победа мафии'],
    ];
  const base: [string, string][] = [
    ['', 'Любой итог'],
    ['w', 'Мои победы'],
    ['l', 'Мои поражения'],
  ];
  return gpl
    ? base.concat([
        ['ws', 'Победы вместе с ним'],
        ['wo', 'Победы против него'],
        ['ls', 'Поражения вместе с ним'],
        ['lo', 'Поражения против него'],
      ])
    : base;
}

/** Сколько карточек показать, чтобы игра id из моих игр (новые сверху) попала в список. */
export function glimFor(M: MyGame[], id: string): number {
  const idx = [...M].reverse().findIndex((g) => g.id === id);
  return Math.max(40, Math.ceil((idx + 1) / 40) * 40);
}
