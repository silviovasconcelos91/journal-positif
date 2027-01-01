import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localDate, createEntry, updateEntry, mergeEntries,
  serializeBackup, parseBackup, backupFilename, exportDue,
} from '../js/entries.js';
import { createGoal } from '../js/goals.js';

const DAY = 86_400_000;
const now = new Date(2027, 0, 1, 0, 30);
const entry = { id: 'a', text: 'Café', date: '2026-12-31', createdAt: 1000, updatedAt: 1000 };

test('localDate uses the phone calendar just after midnight', () => {
  assert.equal(localDate(now), '2027-01-01');
});

test('createEntry trims the text and stamps the entry', () => {
  const created = createEntry('  Café  ', '2027-01-01', now);
  assert.equal(created.text, 'Café');
  assert.equal(created.date, '2027-01-01');
  assert.equal(created.createdAt, now.getTime());
  assert.equal(created.updatedAt, now.getTime());
  assert.notEqual(created.id, createEntry('Café', '2027-01-01', now).id);
});

test('createEntry accepts exactly 140 characters', () => {
  assert.equal(createEntry('a'.repeat(140), '2027-01-01', now).text.length, 140);
});

for (const [name, text, date] of [
  ['blank text', '   ', '2027-01-01'],
  ['141 characters', 'a'.repeat(141), '2027-01-01'],
  ['a future date', 'x', '2027-01-02'],
  ['a date that does not exist', 'x', '2026-02-30'],
  ['an empty date', 'x', ''],
]) {
  test(`createEntry rejects ${name}`, () => {
    assert.throws(() => createEntry(text, date, now));
  });
}

test('updateEntry keeps identity and creation time', () => {
  assert.deepEqual(updateEntry(entry, ' Thé ', '2026-12-30', now), {
    id: 'a', text: 'Thé', date: '2026-12-30', createdAt: 1000, updatedAt: now.getTime(),
  });
});

test('mergeEntries keeps entries from both sides', () => {
  const other = { ...entry, id: 'b' };
  assert.deepEqual(mergeEntries([entry], [other]), [entry, other]);
});

test('mergeEntries keeps the most recent version of an entry', () => {
  const newer = { ...entry, text: 'Newer', updatedAt: 2000 };
  assert.deepEqual(mergeEntries([entry], [newer]), [newer]);
  assert.deepEqual(mergeEntries([newer], [entry]), [newer]);
});

test('mergeEntries keeps the current version on a tie', () => {
  assert.deepEqual(mergeEntries([entry], [{ ...entry, text: 'Other' }]), [entry]);
});

test('a backup can be read back unchanged', () => {
  const data = { entries: [entry], goals: [createGoal({ title: 'Pas', target: 10000, daily: true }, now)] };
  assert.deepEqual(parseBackup(serializeBackup(data, now)), data);
});

test('a backup made before goals existed can still be read', () => {
  const old = JSON.stringify({ app: 'journal-positif', version: 1, entries: [entry] });
  assert.deepEqual(parseBackup(old), { entries: [entry], goals: [] });
});

test('parseBackup rejects anything that is not a complete valid backup', () => {
  const withEntries = (entries) => JSON.stringify({ app: 'journal-positif', version: 1, entries });
  const bad = [
    '', '{}', '[]', 'null',
    JSON.stringify({ app: 'other', version: 1, entries: [entry] }),
    JSON.stringify({ app: 'journal-positif', version: 2, entries: [entry] }),
    JSON.stringify({ app: 'journal-positif', version: 2, entries: [entry], goals: [{ id: 'g' }] }),
    JSON.stringify({ app: 'journal-positif', version: 3, entries: [entry], goals: [] }),
    withEntries([entry, { id: 'b' }]),
    withEntries([entry, null]),
    withEntries([{ ...entry, text: 'a'.repeat(141) }]),
    withEntries([{ ...entry, date: '2026-02-30' }]),
    withEntries([{ ...entry, updatedAt: 'hier' }]),
  ];
  for (const json of bad) assert.throws(() => parseBackup(json), undefined, json);
});

test('backupFilename contains the local date', () => {
  assert.equal(backupFilename(now), 'journal-positif-2027-01-01.json');
});

test('exportDue starts 30 days after an unexported change', () => {
  const at = (ms) => new Date(1000 + ms);
  assert.equal(exportDue([], null, at(90 * DAY)), false);
  assert.equal(exportDue([entry], null, at(29 * DAY)), false);
  assert.equal(exportDue([entry], null, at(30 * DAY)), true);
  assert.equal(exportDue([entry], 1000, at(90 * DAY)), false);
});
