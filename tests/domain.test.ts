import assert from 'node:assert/strict';
import { test } from 'node:test';
import { civilDate, weekStart, addDays, goalForecast, studyStreak, weeklyCapacity } from '../src/domain.ts';

test('São Paulo day changes at the configured hour', () => {
  assert.equal(civilDate(new Date('2026-12-03T04:59:00Z'), 2), '2026-12-02');
  assert.equal(civilDate(new Date('2026-12-03T05:00:00Z'), 2), '2026-12-03');
  assert.equal(civilDate(new Date('2027-01-01T03:00:00Z'), 2), '2026-12-31');
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('goal forecast waits for seven days and uses a trailing window', () => {
  const known = goalForecast({ target: 12, done: 4, created: '2026-11-09', due: '2026-12-14', today: '2026-11-30', observations: 4 });
  assert.deepEqual(known, { percent: 33, required: 4, weeklyRate: 1.33, projected: '2027-01-11', overdue: false });
  const recent = goalForecast({ target: 5, done: 1, created: '2026-11-28', due: '2026-11-29', today: '2026-11-30', observations: 1 });
  assert.equal(recent.projected, null);
  assert.equal(recent.required, null);
  assert.equal(recent.overdue, true);
  assert.equal(goalForecast({ target: 3, done: 4, created: '2026-11-01', due: '2026-11-29', today: '2026-11-30', observations: 4 }).percent, 100);
});

test('streak allows one missed day in each Monday–Sunday week', () => {
  const tracked = ['2026-11-23', '2026-11-24', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-30', '2026-12-01'];
  assert.deepEqual(studyStreak(tracked, '2026-12-02'), { current: 2, best: 5 });
  assert.deepEqual(studyStreak(['2026-11-29', '2026-12-01', '2026-12-03'], '2026-12-03'), { current: 1, best: 2 });
  assert.deepEqual(studyStreak([], '2026-12-02'), { current: 0, best: 0 });
  assert.deepEqual(studyStreak(['2026-11-30', '2026-11-30', '2026-12-05'], '2026-12-03'), { current: 0, best: 1 });
});

test('capacity adds up seven valid daily minute limits', () => {
  assert.equal(weeklyCapacity([90, 90, 90, 90, 90, 150, 0]), 600);
  assert.throws(() => weeklyCapacity([90, 90]));
  assert.throws(() => weeklyCapacity([90, 90, 90, 90, 90, 150, -1]));
});
