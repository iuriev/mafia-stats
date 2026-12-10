import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notReadyYet } from './map.mjs';

const empty = { t: 60, no: null, nicks: Array(10).fill(null), top: '' };
const game = { t: 660, no: '200', nicks: ['Meow', ...Array(9).fill(null)], top: 'Club games 2 | Гра 200' };

test('notReadyYet: свежий эфир, все кадры пустые или не скачались — запись ещё не готова', () => {
  assert.equal(notReadyYet([empty, { ...empty, t: 660 }], '2026-12-09', '2026-12-09'), true);
  assert.equal(notReadyYet([{ t: 60 }, { t: 660 }], '2026-12-09', '2026-12-10'), true);
});

test('notReadyYet: на кадрах есть надписи — запись готова', () => {
  assert.equal(notReadyYet([empty, game], '2026-12-09', '2026-12-09'), false);
  assert.equal(notReadyYet([{ ...empty, top: 'Турнір' }], '2026-12-09', '2026-12-09'), false);
});

test('notReadyYet: старое видео с пустыми кадрами — не «не готово», а просто не наше', () => {
  assert.equal(notReadyYet([empty], '2026-12-01', '2026-12-09'), false);
  assert.equal(notReadyYet([empty], null, '2026-12-09'), false);
});
