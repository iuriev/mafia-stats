import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nickSim, labelSample, matchSegments } from './match.mjs';

const T1 = ['Шило', 'Пані з Привітом', 'Чесний РІЄЛТОР', 'Тато (Вінниця)', 'Кузя2', 'Екстазі', 'KHARKIV', 'Наомі', 'Sarmat', 'Сонечко (vn)'];
const T2 = ['Чесний РІЄЛТОР', 'Аномалия', 'Сонечко (vn)', 'Екстазі', 'Тато (Вінниця)', 'Пані з Привітом', 'Наомі', 'Sarmat', 'KHARKIV', 'Шило'];
const C = [{ id: 'club-187', no: '187', nicks: T1 }, { id: 'club-188', no: '188', nicks: T2 }, { id: 'f1', no: null, nicks: T1.slice().reverse() }];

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
  assert.equal(labelSample({ t: 0, nicks: ocr }, [{ id: 'g', no: null, nicks: ['Сонечко (vn)', 'Шило', 'Пані з Привітом', 'KHARKIV', 'Наомі', 'Тато (Вінниця)', 'Кузя2', 'Аномалия', 'Екстазі', 'Sarmat'] }, ...C]), 'g');
  assert.equal(labelSample({ t: 0, nicks: [null, null, 'Шило'] }, C), null);
});

test('matchSegments: отрезки по номерам, одиночный шум поглощается', () => {
  const s = [0, 150, 300, 450, 600, 750, 900].map((t, i) => ({ t, no: [null, 187, 187, 188, 187, 187, 188][i] }));
  s[3].no = 188; // шум посреди 187
  s.push({ t: 1050, no: 188 });
  assert.deepEqual(matchSegments(s, C), [['club-187', 150, 750], ['club-188', 900, 1050]]);
});
