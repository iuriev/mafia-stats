// Загрузка эталонов старого кода и сериализация как в scripts/legacy-golden.mjs (plain()).
// Эталоны golden/*.json сняты со старого интерфейса (site/index.html + site/private.js коммита 7c6ca1e;
// в рабочей копии этих файлов больше нет, «перенос из site/…» в комментариях кода — ссылки на тот коммит).
// Пересоздать: node scripts/legacy-golden.mjs (читает старый код через git show 7c6ca1e:…);
// golden/ask.json — UPDATE_GOLDEN=1 npx vitest run app/src/private/ask/lib.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NickCtx, RawData } from '../lib/types';

const here = resolve(__dirname);
export const FIXTURE = resolve(here, 'fixtures/data.json');
export const goldenPath = (name: string) => resolve(here, 'golden', name + '.json');
export const hasGolden = (name: string) => existsSync(FIXTURE) && existsSync(goldenPath(name));

export interface Case<I = Record<string, unknown>, O = unknown> {
  input: I;
  output: O;
}
export function golden<I = Record<string, unknown>, O = unknown>(name: string): Case<I, O>[] {
  return (JSON.parse(readFileSync(goldenPath(name), 'utf8')) as { cases: Case<I, O>[] }).cases;
}

let fx: RawData | null = null;
/** Фикстура data.json (зафиксированная выборка). */
export function fixture(): RawData {
  return (fx ??= JSON.parse(readFileSync(FIXTURE, 'utf8')) as RawData);
}
/** Контекст ников как после boot(): OV = {...D.OV}. */
export function ctxOf(D: RawData, OV: NickCtx['OV'] = { ...(D.OV ?? {}) }, v = 1): NickCtx {
  return { D, OV, v };
}

const tag = (v: unknown) => Object.prototype.toString.call(v);
/** Как plain() в legacy-golden: Map → пары, Set → массив, undefined/NaN/Infinity → метки. */
export function plain(v: unknown): unknown {
  if (v === undefined) return '$undefined';
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return '$NaN';
    if (!Number.isFinite(v)) return v > 0 ? '$Infinity' : '$-Infinity';
    return v;
  }
  if (v === null || typeof v !== 'object') return v;
  const t = tag(v);
  if (t === '[object Map]') return [...(v as Map<unknown, unknown>)].map(([k, x]) => [plain(k), plain(x)]);
  if (t === '[object Set]') return [...(v as Set<unknown>)].map(plain);
  if (Array.isArray(v)) return v.map(plain);
  const o: Record<string, unknown> = {};
  for (const k of Object.keys(v)) o[k] = plain((v as Record<string, unknown>)[k]);
  return o;
}

/** Числа — до 12 значащих цифр: Math.pow/exp/log на разных процессорах (macOS arm64 и Linux x64 в CI)
 *  могут расходиться в последнем бите. Для сравнений, где такое встречается (fcModel). */
export function approx(v: unknown): unknown {
  if (typeof v === 'number') return Number.isFinite(v) && !Number.isInteger(v) ? Number(v.toPrecision(12)) : v;
  if (Array.isArray(v)) return v.map(approx);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, approx(x)]));
  return v;
}
