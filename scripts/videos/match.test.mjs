import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nickSim, labelSample, matchSegments } from './match.mjs';

const T1 = ['Шило', 'Пані з Привітом', 'Чесний РІЄЛТОР', 'Тато (Вінниця)', 'Кузя2', 'Екстазі', 'KHARKIV', 'Наомі', 'Sarmat', 'Сонечко (vn)'];
const T2 = ['Чесний РІЄЛТОР', 'Аномалия', 'Сонечко (vn)', 'Екстазі', 'Тато (Вінниця)', 'Пані з Привітом', 'Наомі', 'Sarmat', 'KHARKIV', 'Шило'];
const C = [
  { id: 'club-187', no: '187', nicks: T1 },
  { id: 'club-188', no: '188', nicks: T2 },
  { id: 'f1', no: null, nicks: T1.slice().reverse() },
];

test('nickSim: опечатки OCR и обрезанные ники', () => {
  assert.ok(nickSim('KHARKIN', 'KHARKIV') >= 0.7);
  assert.ok(nickSim('4 Пані з При.', 'Пані з Привітом') >= 0.7);
  assert.ok(nickSim('Тато (Вімки..', 'Тато (Вінниця)') >= 0.7);
  assert.ok(nickSim('Наомі', 'Sarmat') < 0.5);
});

test('labelSample: номер с плашки важнее рассадки', () => {
  assert.equal(labelSample({ t: 0, no: 188, nicks: T1 }, C), 'club-188');
});

test('labelSample: рассадка с опечатками без номера', () => {
  const ocr = ['Сонечко', 'Шило', null, 'KHARKIN', null, null, 'Кузя2', 'Аномалия', null, 'Sarmat'];
  assert.equal(
    labelSample({ t: 0, nicks: ocr }, [
      { id: 'g', no: null, nicks: ['Сонечко (vn)', 'Шило', 'Пані з Привітом', 'KHARKIV', 'Наомі', 'Тато (Вінниця)', 'Кузя2', 'Аномалия', 'Екстазі', 'Sarmat'] },
      ...C,
    ]),
    'g',
  );
  assert.equal(labelSample({ t: 0, nicks: [null, null, 'Шило'] }, C), null);
});

test('matchSegments: отрезки по номерам, одиночный шум поглощается', () => {
  const s = [0, 150, 300, 450, 600, 750, 900].map((t, i) => ({ t, no: [null, 187, 187, 188, 187, 187, 188][i] }));
  s[3].no = 188; // шум посреди 187
  s.push({ t: 1050, no: 188 });
  assert.deepEqual(matchSegments(s, C), [
    ['club-187', 150, 750],
    ['club-188', 900, 1050],
  ]);
});

import { fillGaps } from './map.mjs';

test('fillGaps: игра без плашек перед найденной и сдвиг начала назад', () => {
  const C = [
    { id: 'club-89', no: '89', nicks: [] },
    { id: 'club-90', no: '90', nicks: [] },
    { id: 'club-91', no: '91', nicks: [] },
  ];
  const samples = [];
  for (let t = 60; t < 9000; t += 150) samples.push({ t, no: t >= 4110 && t < 7200 ? 90 : t >= 7260 ? 91 : null });
  const out = fillGaps(
    [
      ['club-90', 4110, 7150],
      ['club-91', 7260, 8900],
    ],
    samples,
    C,
    9000,
  );
  assert.deepEqual(
    out.map((o) => o[0]),
    ['club-89', 'club-90', 'club-91'],
  );
  assert.equal(out[0][1], 60);
  assert.equal(out[0][2], 4110);
  assert.equal(out[1][1], 4110); // перед 90 угаданная 89 — не сдвигаем
});

test('fillGaps: обрезанная плашка — начало игры сдвигается назад не больше чем на 10 мин', () => {
  const C = [
    { id: 'club-2', no: '2', nicks: [] },
    { id: 'club-3', no: '3', nicks: [] },
  ];
  const samples = [];
  for (let t = 60; t < 3000; t += 150) samples.push({ t, no: t >= 660 && t < 2000 ? 2 : t >= 2800 ? 3 : null });
  const out = fillGaps(
    [
      ['club-2', 660, 1950],
      ['club-3', 2810, 2960],
    ],
    samples,
    C,
    3000,
  );
  assert.deepEqual(
    out.map((o) => o[1]),
    [60, 2310],
  ); // 2810 − 600 = 2210 → ближайший кадр 2310
});

test('labelSample: турнир — «Стіл 1 | Гра 2» это игра 2.1', () => {
  const C = [
    { id: 'tour-1.1', no: '1.1', nicks: [] },
    { id: 'tour-2.1', no: '2.1', nicks: [] },
    { id: 'tour-2.2', no: '2.2', nicks: [] },
  ];
  assert.equal(labelSample({ t: 0, no: 2, top: 'Стіл 1 | Гра 2 Mafia', nicks: [] }, C), 'tour-2.1');
  assert.equal(labelSample({ t: 0, no: 1, top: '1 СтІл | pa 1 Mafia', nicks: [] }, C), 'tour-1.1');
  assert.equal(labelSample({ t: 0, no: 2, top: 'Гра 2', nicks: [] }, C), null); // стол не прочитан, а игр 2.x две
});

test('labelSample: турнир — OCR прочитал «Гра 5», а рассадка игры 3', () => {
  const S3 = ['Наомі', 'Чесний РІЄЛТОР', 'KHARKIV', 'Тато (Вінниця)', 'Медіаторка', 'FreeSky', 'Вілсон', 'KOBRA', 'Кузя2', 'Шило'];
  const S5 = ['KHARKIV', 'Шило', 'Кузя2', 'KOBRA', 'FreeSky', 'Наомі', 'Медіаторка', 'Вілсон', 'Тато (Вінниця)', 'Чесний РІЄЛТОР'];
  const C = [
    { id: 't-3.1', no: '3.1', nicks: S3 },
    { id: 't-5.1', no: '5.1', nicks: S5 },
  ];
  assert.equal(
    labelSample({ t: 0, no: 5, top: 'Стіл 1 | Гра 5', nicks: [null, 'Чесний РІЄ', 'KHARKIV', 'Тато (Вінни', null, null, 'Вілсо', null, null, null] }, C),
    't-3.1',
  );
  assert.equal(labelSample({ t: 0, no: 5, top: 'Стіл 1 | Гра 5', nicks: [] }, C), 't-5.1');
});
