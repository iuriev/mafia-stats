// Перевод: все фразы интерфейса есть в uk.json (и склонения), в украинском нет ы/э/ё/ъ, ключи не совпадают с никами.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RN } from '../lib/format';
import { fixture, hasGolden } from '../test/golden';
import i18n, { ru } from './index';
import { uk } from './uk';

const SRC = resolve(__dirname, '..');
const UK = uk as Record<string, string>;
const RU = ru as Record<string, string>;
const FORMS = ['one', 'few', 'many', 'other'];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'private' || e.name === 'test' ? [] : files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') ? [p] : [];
  });
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
const unq = (q: string) => q.slice(1, -1).replace(/\\(.)/g, '$1');

const keys = new Map<string, string>(); // ключ → файл
const plurals = new Map<string, string>();
const literals = new Map<string, string>(); // кириллические строковые литералы (таблицы подписей)
for (const f of files(SRC)) {
  const rel = relative(SRC, f);
  const s = strip(readFileSync(f, 'utf8'));
  for (const m of s.matchAll(/\bt\(\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`$]*`)\s*(,\s*\{\s*count\b)?/g)) {
    const k = unq(m[1]!);
    (m[2] ? plurals : keys).set(k, rel);
  }
  for (const m of s.matchAll(/i18nKey=("[^"]*"|'[^']*'|\{'[^']*'\})/g)) keys.set(unq(m[1]!.replace(/^\{|\}$/g, '')), rel);
  // Подписи в таблицах (вкладки, периоды, кнопки): кириллица в кавычках в .tsx и lib/route.ts.
  if (/\.tsx$/.test(f) || rel.endsWith('route.ts')) {
    for (const m of s.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (CYR.test(m[1]!)) literals.set(unq(`'${m[1]}'`), rel);
  }
}

describe('uk.json', () => {
  it('нашёл фразы в коде', () => {
    expect(keys.size).toBeGreaterThan(30);
    expect(plurals.size).toBeGreaterThan(0);
  });

  it('все литеральные ключи t() есть в uk.json', () => {
    const miss = [...keys].filter(([k]) => !(k in UK) && !FORMS.some((x) => `${k}_${x}` in UK)).map(([k, f]) => `${f}: ${k}`);
    expect(miss).toEqual([]);
  });

  it('у ключей со склонением есть все формы в ru.json и uk.json', () => {
    const miss: string[] = [];
    for (const [k, f] of plurals)
      for (const x of FORMS) {
        if (!(`${k}_${x}` in UK)) miss.push(`${f}: uk ${k}_${x}`);
        if (!(`${k}_${x}` in RU)) miss.push(`${f}: ru ${k}_${x}`);
      }
    expect(miss).toEqual([]);
  });

  it('подписи в таблицах компонентов и названия ролей переведены', () => {
    const NOTR = new Set(['Рус', 'Укр']); // названия языков на кнопках не переводятся
    const miss = [...literals].filter(([k]) => !NOTR.has(k) && !(k in UK) && !FORMS.some((x) => `${k}_${x}` in UK)).map(([k, f]) => `${f}: ${k}`);
    expect(miss).toEqual([]);
    for (const r of Object.values(RN)) expect(UK[r]).toBeTruthy();
  });

  it('в украинском нет ы, э, ё, ъ', () => {
    const bad = Object.entries(UK)
      .filter(([, v]) => /[ыэёъЫЭЁЪ]/.test(v))
      .map(([k, v]) => `${k} → ${v}`);
    expect(bad).toEqual([]);
  });

  it.skipIf(!hasGolden('roster'))('ни один ключ не совпадает с ником игрока', () => {
    const D = fixture();
    const nicks = new Set([...Object.values(D.PL), ...D.FN].map((n) => n.trim()));
    const hit = Object.keys(UK).filter((k) => nicks.has(k.trim()) || nicks.has(k.replace(/_(one|few|many|other)$/, '')));
    if (hit.length) console.error('Ключи uk.json совпадают с никами:', hit);
    expect(hit).toEqual([]);
  });
});

describe('склонения', () => {
  const tr = (lng: string, key: string, count: number) => i18n.getFixedT(lng)(key, { count });
  it('игра / игры / игр', () => {
    expect([1, 2, 5, 11, 21, 22, 25, 0].map((n) => tr('ru', '{{count}} игр', n))).toEqual([
      '1 игра',
      '2 игры',
      '5 игр',
      '11 игр',
      '21 игра',
      '22 игры',
      '25 игр',
      '0 игр',
    ]);
    expect([1, 2, 5, 11, 21, 22, 25, 0].map((n) => tr('uk', '{{count}} игр', n))).toEqual([
      '1 гра',
      '2 гри',
      '5 ігор',
      '11 ігор',
      '21 гра',
      '22 гри',
      '25 ігор',
      '0 ігор',
    ]);
  });
  it('раз / раза', () => {
    expect([1, 2, 5, 12, 23].map((n) => tr('ru', '{{count}} раз', n))).toEqual(['1 раз', '2 раза', '5 раз', '12 раз', '23 раза']);
    expect([1, 2, 5, 12, 23].map((n) => tr('uk', '{{count}} раз', n))).toEqual(['1 раз', '2 рази', '5 разів', '12 разів', '23 рази']);
  });
  it('без словаря русский ключ возвращается как есть', () => {
    expect(i18n.getFixedT('ru')('Обзор')).toBe('Обзор');
    expect(i18n.getFixedT('uk')('Обзор')).toBe('Огляд');
    expect(i18n.getFixedT('uk')('Фраза, которой нет: точно.')).toBe('Фраза, которой нет: точно.');
  });
});
