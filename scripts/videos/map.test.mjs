import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notReadyYet, shouldRetry } from './map.mjs';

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

test('shouldRetry: «нет игр на эту дату» повторяем, пока видео свежее', () => {
  const old = { date: '2026-12-09', dur: 9000, games: [], note: 'нет игр на эту дату' };
  assert.equal(shouldRetry(old, '2026-12-10'), true);
  assert.equal(shouldRetry(old, '2026-12-23'), true);
});

test('shouldRetry: старое видео без игр на сайте больше не берём (турнир 16.08.2026)', () => {
  const old = { date: '2026-08-16', dur: 26372, games: [], note: 'нет игр на эту дату' };
  assert.equal(shouldRetry(old, '2026-12-28'), false);
  assert.equal(shouldRetry({ ...old, date: '2026-12-09' }, '2026-12-24'), false);
});

test('shouldRetry: трансляция шла (длина 0) — повторяем; готовое и новое видео — нет', () => {
  assert.equal(shouldRetry({ date: '2026-08-16', dur: 0, games: [], note: 'короткое видео' }, '2026-12-28'), true);
  assert.equal(shouldRetry({ date: '2026-12-09', dur: 300, games: [], note: 'короткое видео' }, '2026-12-10'), false);
  assert.equal(shouldRetry({ date: '2026-12-09', dur: 9000, games: [[1, 60, 900]] }, '2026-12-10'), false);
  assert.equal(shouldRetry(undefined, '2026-12-10'), false);
});
