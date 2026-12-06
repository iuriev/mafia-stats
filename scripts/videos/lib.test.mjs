import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTitleDate, parseTitleDayMonth, tableFromTitle, sliceSubs, validateSpeeches, parseVtt } from './lib.mjs';

test('parseTitleDate: форматы названий канала', () => {
  assert.equal(parseTitleDate('2.12..2026 Відкритий вечір Стіл 1'), '2026-12-02');
  assert.equal(parseTitleDate('03.12.25 Відкритий вечір Cappuccino Mafia Club'), '2025-12-03');
  assert.equal(parseTitleDate('Фінал літа 20.09.26 Cappuccino Mafia Club_ Малий кубок'), '2026-09-20');
  assert.equal(parseTitleDate('1.04.26 - Відкритий вечір Cappuccino Mafia Club'), '2026-04-01');
  assert.equal(parseTitleDate('Кубок Літа 2024 Cappuccino Mafia Club 8.09.24'), '2024-09-08');
  assert.equal(parseTitleDate('Sorting Hat'), null);
  assert.equal(parseTitleDate('22.11 фанки'), null);
  assert.equal(parseTitleDayMonth('22.11 фанки'), '11-22');
});

test('tableFromTitle', () => {
  assert.equal(tableFromTitle('2.12.2026 Відкритий вечір. Стіл 2'), 2);
  assert.equal(tableFromTitle('Операція: Цілком таємно. Стіл 1'), 1);
  assert.equal(tableFromTitle('27.11.2026 Закритий вечір'), null);
});

test('sliceSubs: только строки внутри отрезка', () => {
  const lines = [
    { t: 5, text: 'a' },
    { t: 65, text: 'b' },
    { t: 3700, text: 'c' },
  ];
  assert.equal(sliceSubs(lines, 60, 4000), '[1:05] b\n[1:01:40] c');
});

test('validateSpeeches: отбрасывает чужие слоты и время вне игры', () => {
  const raw = [
    { slot: 7, start: '23:09', end: '24:04', kind: 'day', text: 'Играет 1–2.' },
    { slot: 11, start: 1400, end: 1460, kind: 'day', text: 'x' },
    { slot: 3, start: 9000, end: 9060, kind: 'day', text: 'вне игры' },
    { slot: 2, start: 1500, kind: 'weird', text: 'без конца' },
    { slot: 4, start: 1600, end: 1650, kind: 'day', text: '' },
  ];
  assert.deepEqual(validateSpeeches(raw, 1080, 3330), [
    [7, 1389, 1444, 'day', 'Играет 1–2.'],
    [2, 1500, 1560, 'other', 'без конца'],
  ]);
});

test('parseVtt: убирает повторы бегущих субтитров и теги', () => {
  const vtt =
    'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nпривіт<00:00:01.500><c> місто</c>\n\n00:00:02.000 --> 00:00:03.000\nпривіт місто\n\n01:00:03.000 --> 01:00:04.000\n&gt;&gt; час';
  assert.deepEqual(parseVtt(vtt), [
    { t: 1, text: 'привіт місто' },
    { t: 3603, text: '>> час' },
  ]);
});

import { bestSegments, speechesFor } from './lib.mjs';
import { matchSegments } from './match.mjs';

test('bestSegments: игра в двух частях трансляции — берётся самый длинный отрезок; границы соседей', () => {
  const m = bestSegments({
    A: {
      games: [
        ['g2', 4000, 6000],
        ['g1', 100, 3000],
      ],
    },
    B: { games: [['g2', 50, 900]] },
  });
  assert.deepEqual(m.get('g2'), { v: 'A', a: 4000, b: 6000, prevEnd: 3000, nextStart: Infinity });
  assert.deepEqual(m.get('g1'), { v: 'A', a: 100, b: 3000, prevEnd: 0, nextStart: 4000 });
});

test('speechesFor: речи с другого видео или отрезка не показываются', () => {
  const seg = { v: 'A', a: 100 };
  assert.deepEqual(speechesFor({ v: 'A', a: 100, s: [[1]] }, seg), [[1]]);
  assert.equal(speechesFor({ v: 'B', a: 100, s: [[1]] }, seg), null);
  assert.equal(speechesFor({ v: 'A', a: 200, s: [[1]] }, seg), null);
  assert.equal(speechesFor(undefined, seg), null);
});

test('matchSegments: прерванная игра не растягивается поверх другой', () => {
  const C = [
    { id: 'a', no: '1', nicks: [] },
    { id: 'b', no: '2', nicks: [] },
  ];
  const s = [1, 1, 1, 2, 2, 2, 1, 1].map((no, i) => ({ t: i * 100, no }));
  assert.deepEqual(matchSegments(s, C), [
    ['a', 0, 200],
    ['b', 300, 500],
  ]);
});

import { coverage } from './whisper.mjs';

test('coverage: обрывающиеся субтитры видны как неполное покрытие', () => {
  const lines = [];
  for (let t = 0; t < 7818; t += 5) lines.push({ t, text: 'x' });
  assert.equal(coverage(lines, 0, 3000), 1);
  assert.ok(coverage(lines, 7842, 11404) === 0);
  assert.ok(coverage(lines, 6000, 9000) < 0.85);
  assert.equal(coverage(null, 0, 600), 0);
});

import { gaps, isNoise, dedupe } from './whisper.mjs';

test('gaps: «[сміх]» не закрывает дыру — пропущенная речь видна', () => {
  // 18.11.2026, игра 149: после «Пан Харків.» в 36:51 только «[сміх]» в 36:56, следующая речь — 37:53
  const lines = [
    { t: 2205, text: 'Все, що зв’язано' },
    { t: 2211, text: 'Пан Харків.' },
    { t: 2216, text: '>> [сміх]' },
    { t: 2273, text: 'Час не продовжуйте.' },
    { t: 2275, text: 'на голосування' },
  ];
  assert.ok(isNoise('>> [сміх]'));
  assert.ok(!isNoise('>> Дякую'));
  assert.deepEqual(gaps(lines, 2205, 2280), [[2214, 2273]]);
});

test('dedupe: зацикливание Whisper схлопывается', () => {
  assert.equal(dedupe('Я б сидел на один, ну я б що згорел, ну я б що згорел, ну я б що згорел, ну за що?'), 'Я б сидел на один, ну я б що згорел, ну за що?');
  assert.equal(dedupe('вийшло, вийшло, вийшло, вийшло'), 'вийшло');
  assert.equal(dedupe('1-2, 1-2'), '1-2, 1-2'); // два раза — это ещё речь
});

test('validateSpeeches: этап речи — число игроков, попил, причина ухода', () => {
  const out = validateSpeeches(
    [
      { slot: 1, start: '1:00', end: '2:00', kind: 'day', alive: 10, text: 'в 0' },
      { slot: 3, start: '3:00', end: '3:40', kind: 'last', alive: 9, why: 'night', text: 'ПУ' },
      { slot: 4, start: '4:00', end: '4:30', kind: 'split', alive: 8, text: 'попил' },
      { slot: 5, start: '5:00', end: '5:30', kind: 'day', alive: 15, text: 'без этапа' },
    ],
    0,
    600,
  );
  assert.deepEqual(
    out.map((r) => r.slice(3)),
    [
      ['day', 'в 0', 10, ''],
      ['last', 'ПУ', 9, 'night'],
      ['split', 'попил', 8, ''],
      ['day', 'без этапа'],
    ],
  );
});

import { clean } from './whisper.mjs';

test('clean: мусор Whisper на тишине убирается', () => {
  const out = clean([
    { t: 1, text: 'Thank you.' },
    { t: 2, text: 'Продолжение следует...' },
    { t: 3, text: 'Выставляю 7.' },
    { t: 4, text: 'Выставляю 7.' },
    { t: 5, text: '...' },
    { t: 6, text: 'Субтитры сделал DimaTorzok' },
    { t: 6.5, text: 'Ммммммммммммммм' },
    { t: 7, text: 'Дякую, пані Кобра.' },
  ]);
  assert.deepEqual(
    out.map((l) => l.t),
    [3, 7],
  );
});
