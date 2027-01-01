import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../js/store.js';

const entry = { id: 'a', text: 'Café', date: '2026-12-31', createdAt: 1000, updatedAt: 1000 };
const goal = {
  id: 'g', title: 'Pas', target: 10000, daily: true, day: '2026-12-31',
  progress: { day: '2026-12-31', value: 0 }, createdAt: 1000, updatedAt: 1000,
};
let count = 0;
const freshName = () => `test-${count++}`;

test('entries survive reopening the store', async () => {
  const name = freshName();
  await (await openStore(name)).put(entry);
  assert.deepEqual(await (await openStore(name)).all(), [entry]);
});

test('remove deletes an entry', async () => {
  const store = await openStore(freshName());
  await store.put(entry);
  await store.remove('a');
  assert.deepEqual(await store.all(), []);
});

test('importAll merges without deleting or duplicating', async () => {
  const store = await openStore(freshName());
  const other = { ...entry, id: 'b' };
  await store.put(entry);
  await store.importAll({ entries: [other], goals: [goal] });
  await store.importAll({ entries: [other], goals: [goal] });
  assert.deepEqual(await store.allGoals(), [goal]);
  assert.deepEqual(await store.all(), [entry, other]);
});

test('last export time is remembered', async () => {
  const store = await openStore(freshName());
  assert.equal(await store.getLastExport(), null);
  await store.setLastExport(42);
  assert.equal(await store.getLastExport(), 42);
});

test('the store reconnects after the browser drops the connection', async () => {
  const realOpen = indexedDB.open;
  let connection;
  indexedDB.open = function open(...args) {
    const request = realOpen.apply(this, args);
    request.addEventListener('success', () => { connection = request.result; });
    return request;
  };
  try {
    const store = await openStore(freshName());
    connection.close();
    await store.put(entry);
    connection.close();
    assert.deepEqual(await store.all(), [entry]);
    connection.close();
    await store.importAll({ entries: [{ ...entry, id: 'b' }], goals: [] });
    assert.equal((await store.all()).length, 2);
  } finally {
    indexedDB.open = realOpen;
  }
});

test('moments saved by the first version survive the update', async () => {
  const name = freshName();
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('entries', { keyPath: 'id' }).put(entry);
      request.result.createObjectStore('meta').put(42, 'lastExportAt');
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = reject;
  });
  const store = await openStore(name);
  assert.deepEqual(await store.all(), [entry]);
  assert.equal(await store.getLastExport(), 42);
  await store.putGoal(goal);
  assert.deepEqual(await store.allGoals(), [goal]);
  await store.removeGoal('g');
  assert.deepEqual(await store.allGoals(), []);
});
