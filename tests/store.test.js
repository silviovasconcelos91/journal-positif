import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../js/store.js';

const entry = { id: 'a', text: 'Café', date: '2026-12-31', createdAt: 1000, updatedAt: 1000 };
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

test('importEntries merges without deleting or duplicating', async () => {
  const store = await openStore(freshName());
  const other = { ...entry, id: 'b' };
  await store.put(entry);
  await store.importEntries([other]);
  const result = await store.importEntries([other]);
  assert.deepEqual(result, [entry, other]);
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
    assert.equal((await store.importEntries([{ ...entry, id: 'b' }])).length, 2);
  } finally {
    indexedDB.open = realOpen;
  }
});
