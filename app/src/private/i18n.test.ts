// Перевод приватной части: все фразы из src/private/** есть в общем + приватном uk.json (и склонения),
// в украинском нет ы/э/ё/ъ, ключи не совпадают с никами. Общий тест (i18n/i18n.test.ts) private/ не смотрит.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ru as ruBase } from '../i18n';
import { uk as ukBase } from '../i18n/uk';
import { fixture, hasGolden } from '../test/golden';
import ukAsk from './ask/uk.json';
import ruYear from './year/ru.json';
import ukYear from './year/uk.json';
import ruPriv from './ru.json';
import ukPriv from './uk.json';

const DIR = resolve(__dirname);
/** Приватные словари: «Подготовка к игре» и «Ники» (uk.json/ru.json), «Спросить» (ask/uk.json), «Как прошёл год» (year/). */
const UK_PRIV: Record<string, string> = { ...ukPriv, ...ukAsk, ...ukYear };
const UK: Record<string, string> = { ...(ukBase as Record<string, string>), ...UK_PRIV };
const RU: Record<string, string> = { ...(ruBase as Record<string, string>), ...ruPriv, ...ruYear };
const FORMS = ['one', 'few', 'many', 'other'];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}
// Комментарии — только с начала строки или после пробела (в регулярках кода бывают «*/» и «//»).
const strip = (s: string) => s.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/.*$/gm, '$1');
const CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
const unq = (q: string) => q.slice(1, -1).replace(/\\(.)/g, '$1');
const Q = `('(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")`;

const keys = new Map<string, string>();
const plurals = new Map<string, string>();
for (const f of files(DIR)) {
  const rel = relative(DIR, f);
  const s = strip(readFileSync(f, 'utf8'));
  for (const m of s.matchAll(new RegExp(`\\b(?:t|K)\\(\\s*${Q}\\s*(,\\s*\\{\\s*count\\b)?`, 'g'))) (m[2] ? plurals : keys).set(unq(m[1]!), rel);
  for (const m of s.matchAll(new RegExp(`\\brich\\(\\s*t\\s*,\\s*${Q}`, 'g'))) keys.set(unq(m[1]!), rel);
  // Подписи в таблицах и пропсах компонентов: любая кириллица в кавычках в .tsx.
  if (f.endsWith('.tsx')) for (const m of s.matchAll(new RegExp(Q, 'g'))) if (CYR.test(m[1]!)) keys.set(unq(m[1]!), rel);
}

describe('приватный перевод', () => {
  it('нашёл фразы в коде', () => {
    expect(keys.size).toBeGreaterThan(100);
    expect(plurals.size).toBeGreaterThan(0);
  });

  it('все фразы есть в uk.json (общем или приватном)', () => {
    const miss = [...keys].filter(([k]) => !(k in UK) && !FORMS.some((x) => `${k}_${x}` in UK)).map(([k, f]) => `${f}: ${k}`);
    expect(miss).toEqual([]);
  });

  it('у фраз со склонением есть все формы', () => {
    const miss: string[] = [];
    for (const [k, f] of plurals)
      for (const x of FORMS) {
        if (!(`${k}_${x}` in UK)) miss.push(`${f}: uk ${k}_${x}`);
        if (!(`${k}_${x}` in RU)) miss.push(`${f}: ru ${k}_${x}`);
      }
    expect(miss).toEqual([]);
  });

  it('параметры {{…}} в переводе те же, что в ключе', () => {
    const ps = (s: string) =>
      [...s.matchAll(/\{\{(\w+)\}\}/g)]
        .map((m) => m[1])
        .sort()
        .join(',');
    const bad = Object.entries(UK_PRIV)
      .filter(([k, v]) => ps(k.replace(/_(one|few|many|other)$/, '')) !== ps(v))
      .map(([k, v]) => `${k} → ${v}`);
    expect(bad).toEqual([]);
  });

  it('в украинском нет ы, э, ё, ъ', () => {
    const bad = Object.entries(UK_PRIV)
      .filter(([, v]) => /[ыэёъЫЭЁЪ]/.test(v))
      .map(([k, v]) => `${k} → ${v}`);
    expect(bad).toEqual([]);
  });

  it.skipIf(!hasGolden('roster'))('ни один ключ не совпадает с ником игрока', () => {
    const D = fixture();
    const nicks = new Set([...Object.values(D.PL), ...D.FN].map((n) => n.trim()));
    const hit = [...Object.keys(UK_PRIV), ...Object.keys(ruPriv), ...Object.keys(ruYear)].filter(
      (k) => nicks.has(k.trim()) || nicks.has(k.replace(/_(one|few|many|other)$/, '')),
    );
    expect(hit).toEqual([]);
  });
});
