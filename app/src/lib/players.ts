// Игроки: связь ников fiim с uid imafia (с учётом правок), ключи, имена, коды для адреса, ростер.
// Перенос mapNick/method/KEY/name/isF/initial/code/fromCode/roster/resolveMe из site/index.html.
import { cmpCodes } from './route';
import type { NickCtx, NickMethod, PlayerKey, RawData } from './types';

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Ник fiim → uid imafia (правка важнее автоматической связи) или null. */
export function mapNick(c: NickCtx, n: string): number | null {
  if (own(c.OV, n)) return c.OV[n] ?? null;
  const fm = c.D.FM[n];
  return fm ? fm[0] : null;
}

/** Способ связи ника: из правок — manual/none, иначе из FM. */
export function method(c: NickCtx, n: string): NickMethod {
  if (own(c.OV, n)) return c.OV[n] == null ? 'none' : 'manual';
  const fm = c.D.FM[n];
  return fm ? fm[1] : 'none';
}

const keyFns = new WeakMap<NickCtx, (p: number) => PlayerKey>();
/** Функция «номер в месте → ключ игрока» (KEY); одна на контекст, чтобы по ней кэшировать выборки. */
export function makeKey(c: NickCtx): (p: number) => PlayerKey {
  let f = keyFns.get(c);
  if (!f) {
    f = (p: number): PlayerKey => {
      if (p > 0) return p;
      const n = c.D.FN[-p - 1] as string;
      const u = mapNick(c, n);
      return u != null ? u : `f:${n}`;
    };
    keyFns.set(c, f);
  }
  return f;
}

export const isF = (k: PlayerKey): k is `f:${string}` => typeof k !== 'number';

/** Имя игрока: ник imafia (или #uid) либо ник fiim. */
export function name(D: Pick<RawData, 'PL'>, k: PlayerKey): string {
  return typeof k === 'number' ? (D.PL[k] || '#' + k) : k.slice(2);
}

/** Буква для аватара. */
export function initial(D: Pick<RawData, 'PL'>, k: PlayerKey): string {
  return (name(D, k).replace(/[^\p{L}\p{N}]/gu, '')[0] || '?').toUpperCase();
}

/** Код игрока для адреса: p<uid> или f<индекс в FN>; неизвестный ник fiim → владелец. */
export function code(D: Pick<RawData, 'FN' | 'ME'>, k: PlayerKey): string {
  if (typeof k === 'number') return 'p' + k;
  const i = D.FN.indexOf(k.slice(2));
  return i >= 0 ? 'f' + i : 'p' + D.ME;
}

/** Код из адреса → ключ игрока или null. */
export function fromCode(c: NickCtx, s: string): PlayerKey | null {
  if (s[0] === 'p') {
    const n = +s.slice(1);
    return c.D.PL[n] != null ? n : null;
  }
  const n = c.D.FN[+s.slice(1)];
  if (n == null) return null;
  const u = mapNick(c, n);
  return u != null ? u : `f:${n}`;
}

export interface Roster {
  /** [ключ, игр] по убыванию числа игр (дубли fiim не считаются). */
  list: [PlayerKey, number][];
  /** «Имя» или «Имя (fiim)» → ключ. */
  byLabel: Map<string, PlayerKey>;
}

const rosters = new WeakMap<NickCtx, Roster>();
/** Все игроки клуба с числом игр; кэш на контекст (то есть на версию правок). */
export function roster(c: NickCtx): Roster {
  const hit = rosters.get(c);
  if (hit) return hit;
  const KEY = makeKey(c);
  const cnt = new Map<PlayerKey, number>();
  for (const g of c.D.G) {
    if (g[1] === 'f' && g[7]) continue;
    for (const s of g[6]) {
      const k = KEY(s[0]);
      cnt.set(k, (cnt.get(k) || 0) + 1);
    }
  }
  const list = [...cnt].sort((a, b) => b[1] - a[1]);
  const byLabel = new Map<string, PlayerKey>();
  for (const [k] of list) byLabel.set(name(c.D, k) + (isF(k) ? ' (fiim)' : ''), k);
  const r = { list, byLabel };
  rosters.set(c, r);
  return r;
}

/** Выбранный игрок: сохранённый, если он есть в ростере, иначе владелец. */
export function resolveMe(c: NickCtx, saved: PlayerKey | null): PlayerKey {
  if (saved != null && roster(c).list.some(([x]) => x === saved)) return saved;
  return c.D.ME;
}

/** Число игр игрока по ростеру. */
export function gamesOf(c: NickCtx, k: PlayerKey): number {
  return (roster(c).list.find(([x]) => x === k) || [0, 0])[1];
}

/** Пара «Сравнения» из аргумента адреса: A — слева (по умолчанию игрок сайта me), B — справа или null
 *  (нет, неизвестен или тот же, что слева). */
export function cmpPlayers(c: NickCtx, arg: string, me: PlayerKey): { A: PlayerKey; B: PlayerKey | null } {
  const { a, b } = cmpCodes(arg);
  const A = (a ? fromCode(c, a) : null) ?? me;
  const B = b ? fromCode(c, b) : null;
  return { A, B: B != null && B !== A ? B : null };
}
