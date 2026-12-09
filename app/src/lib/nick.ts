// Нормализация ников и нечёткий поиск игрока (перенос normNick/lev/fcIndex/fcClean/fcMatch/whoHits из site/index.html).
import { isF, mapEmo, mapNick, name, roster } from './players';
import type { NickCtx, PlayerKey } from './types';

const TRL: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  і: 'i',
  ї: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'u',
  я: 'a',
};

/** Ник → латиница без повторов и знаков, для сравнения кириллических и латинских написаний. */
export function normNick(x: unknown): string {
  let o = '';
  for (const ch of String(x).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')) o += TRL[ch] ?? ch;
  return o
    .replace(/kh/g, 'h')
    .replace(/ts/g, 'c')
    .replace(/ph/g, 'f')
    .replace(/[yj]/g, 'i')
    .replace(/w/g, 'v')
    .replace(/x/g, 'ks')
    .replace(/q/g, 'k')
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1+/g, '$1');
}

/** Расстояние Левенштейна. */
export function lev(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length,
    n = b.length;
  if (!m || !n) return m || n;
  let p = [...Array(n + 1).keys()];
  for (let i = 1; i <= m; i++) {
    const c = [i];
    for (let j = 1; j <= n; j++) c[j] = Math.min(p[j]! + 1, c[j - 1]! + 1, p[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[n]!;
}

export interface NickEntry {
  k: PlayerKey;
  /** Игр всего. */
  n: number;
  /** Написание (имя или связанный ник fiim). */
  a: string;
  raw: string;
  nn: string;
  ws: string[];
}

const idx = new WeakMap<NickCtx, NickEntry[]>();
/** Все написания всех игроков (ник imafia + связанные ники fiim и emotion); кэш на контекст. */
export function fcIndex(c: NickCtx): NickEntry[] {
  const hit = idx.get(c);
  if (hit) return hit;
  const list: NickEntry[] = [];
  // связанные ники emotion: uid → написания
  const emo = new Map<PlayerKey, string[]>();
  for (const [pid, n] of Object.entries(c.D.EP || {})) {
    const u = n ? mapEmo(c, pid) : null;
    if (u != null) emo.set(u, [...(emo.get(u) || []), n]);
  }
  for (const [k, n] of roster(c).list) {
    const al = new Set([name(c.D, k)]);
    if (!isF(k)) for (const f of c.D.FN) if (mapNick(c, f) === k) al.add(f);
    for (const e of emo.get(k) || []) al.add(e);
    for (const a of al)
      list.push({
        k,
        n,
        a,
        raw: a.toLowerCase().trim(),
        nn: normNick(a),
        ws: a
          .split(/[\s()[\]_.,-]+/)
          .map(normNick)
          .filter((w) => w.length >= 3),
      });
  }
  idx.set(c, list);
  return list;
}

/** Убирает приписку в скобках в конце и обращения «пан/пані/mr…». */
export function fcClean(q: unknown): string {
  let x = String(q)
    .replace(/\s*[([][^)\]]{0,12}[)\]]\s*$/, '')
    .trim();
  x = x.replace(/^(?:пані|пан|пани|pani|pan|mr\.?|mrs\.?|ms\.?)\s+/i, '').trim();
  return x || String(q).trim();
}

export interface NickHit {
  k: PlayerKey;
  n: number;
  sc: number;
  a: string;
}

/** До 6 лучших совпадений ника с игроками клуба (оценка sc: 1.01 — точное, ниже — похожее). */
export function fcMatch(c: NickCtx, q0: unknown): NickHit[] {
  const best = new Map<PlayerKey, NickHit>();
  const noPar =
    String(q0)
      .replace(/\s*[([][^)\]]{0,12}[)\]]\s*$/, '')
      .trim() || String(q0).trim();
  for (const q of new Set([fcClean(q0), noPar])) {
    const raw = q.toLowerCase().trim(),
      qn = normNick(q);
    for (const e of fcIndex(c)) {
      let sc: number;
      if (e.raw === raw) sc = 1.01;
      else if (!qn || !e.nn) sc = 0;
      else if (e.nn === qn) sc = 0.97;
      else {
        const mn = Math.min(qn.length, e.nn.length),
          mx = Math.max(qn.length, e.nn.length);
        sc = 1 - lev(qn, e.nn) / mx;
        if (mn >= 4 && mn / mx >= 0.5 && (e.nn.includes(qn) || qn.includes(e.nn))) sc = Math.max(sc, 0.78 + (0.15 * mn) / mx);
        if (qn.length >= 3 && e.ws.length > 1 && e.ws.includes(qn)) sc = Math.max(sc, 0.9);
      }
      sc += Math.min(0.02, e.n / 20000);
      const o = best.get(e.k);
      if (!o || sc > o.sc) best.set(e.k, { k: e.k, n: e.n, sc, a: e.a });
    }
  }
  return [...best.values()].sort((a, b) => b.sc - a.sc).slice(0, 6);
}

/** Поиск в выборе игрока: q — в нижнем регистре, без пробелов по краям. Сначала те, чьё имя начинается с q. */
export function whoHits(c: NickCtx, q: string, list: [PlayerKey, number][] = roster(c).list): [PlayerKey, number][] {
  const qn = normNick(q);
  const hit = new Set<PlayerKey>();
  for (const e of fcIndex(c)) if (e.raw.includes(q) || (qn.length >= 2 && e.nn.includes(qn))) hit.add(e.k);
  const st = (k: PlayerKey) => (name(c.D, k).toLowerCase().startsWith(q) ? 1 : 0);
  return list.filter(([k]) => hit.has(k)).sort((a, b) => st(b[0]) - st(a[0]) || b[1] - a[1]);
}
