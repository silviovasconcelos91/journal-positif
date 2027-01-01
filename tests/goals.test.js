import test from 'node:test';
import assert from 'node:assert/strict';
import {
  goalDay, parseNumber, createGoal, updateGoal, setProgress, progressValue,
  goalRatio, goalsOfDay, overallRatio, isGoal,
} from '../js/goals.js';

const at = (day, hour, minute = 0) => new Date(2027, 0, day, hour, minute);
const now = at(10, 20);
const steps = createGoal({ title: ' Pas ', target: 10000, daily: true }, now);
const call = createGoal({ title: 'Appeler', target: null, daily: false }, now);

test('a goal day runs from 4 am to 4 am', () => {
  assert.equal(goalDay(at(11, 3, 59)), '2027-01-10');
  assert.equal(goalDay(at(11, 4)), '2027-01-11');
});

test('parseNumber reads French numbers', () => {
  for (const text of ['10000', '10 000', '10\u00a0000', '10\u202f000']) assert.equal(parseNumber(text), 10000);
  assert.equal(parseNumber('1,5'), 1.5);
  assert.equal(parseNumber(' '), null);
  for (const text of ['abc', '-5', '1,2,3', '1e5', 'Infinity']) assert.throws(() => parseNumber(text), undefined, text);
});

test('createGoal trims the title and starts at zero', () => {
  assert.equal(steps.title, 'Pas');
  assert.equal(progressValue(steps, now), 0);
  assert.ok(isGoal(steps) && isGoal(call));
});

test('createGoal rejects a blank or long title and a zero target', () => {
  assert.throws(() => createGoal({ title: ' ', target: null, daily: true }, now));
  assert.throws(() => createGoal({ title: 'a'.repeat(61), target: null, daily: true }, now));
  assert.throws(() => createGoal({ title: 'x', target: 0, daily: true }, now));
});

test('progress lasts until 4 am, then starts again', () => {
  const done = setProgress(steps, 6000, now);
  assert.equal(goalRatio(done, at(11, 3)), 0.6);
  assert.equal(goalRatio(done, at(11, 5)), 0);
});

test('a goal never counts for more than 100 %', () => {
  assert.equal(goalRatio(setProgress(steps, 15000, now), now), 1);
});

test('one-off goals leave the next day, daily ones stay', () => {
  assert.deepEqual(goalsOfDay([steps, call], now), [steps, call]);
  assert.deepEqual(goalsOfDay([steps, call], at(11, 12)), [steps]);
});

test('overall progress is the average of the goals of the day', () => {
  const goals = [setProgress(steps, 5000, now), setProgress(call, 1, now)];
  assert.equal(overallRatio(goals, now), 0.75);
  assert.equal(overallRatio([], now), null);
});

test('editing keeps progress unless the kind of goal changes', () => {
  const done = setProgress(steps, 5000, now);
  const fields = { title: 'Marche', target: 20000, daily: true };
  assert.equal(goalRatio(updateGoal(done, fields, now), now), 0.25);
  assert.equal(goalRatio(updateGoal(done, { ...fields, target: null }, now), now), 0);
});

test('a daily goal made one-off belongs to today', () => {
  const later = at(15, 12);
  const edited = updateGoal(steps, { title: 'Pas', target: 10000, daily: false }, later);
  assert.equal(goalsOfDay([edited], later).length, 1);
});

test('isGoal refuses damaged goals', () => {
  for (const bad of [null, {}, { ...steps, title: '' }, { ...steps, target: -1 }, { ...steps, daily: 'oui' },
    { ...steps, progress: null }, { ...steps, progress: { day: 'x', value: 1 } }, { ...steps, updatedAt: null }]) {
    assert.equal(isGoal(bad), false);
  }
});
