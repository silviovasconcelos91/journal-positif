import { mergeEntries } from './entries.js';

const LAST_EXPORT = 'lastExportAt';

function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Resolves once the transaction is committed, not merely requested.
function committed(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

export async function openStore(name = 'journal-positif') {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('entries', { keyPath: 'id' });
    request.result.createObjectStore('meta');
  };
  const db = await result(request);

  function write(storeName, action) {
    const tx = db.transaction(storeName, 'readwrite');
    action(tx.objectStore(storeName));
    return committed(tx);
  }

  return {
    all: () => result(db.transaction('entries').objectStore('entries').getAll()),
    put: (entry) => write('entries', (entries) => entries.put(entry)),
    remove: (id) => write('entries', (entries) => entries.delete(id)),

    async importEntries(incoming) {
      const tx = db.transaction('entries', 'readwrite');
      const done = committed(tx);
      const entries = tx.objectStore('entries');
      const read = entries.getAll();
      let merged;
      read.onsuccess = () => {
        merged = mergeEntries(read.result, incoming);
        for (const entry of merged) entries.put(entry);
      };
      await done;
      return merged;
    },

    getLastExport: async () => (
      await result(db.transaction('meta').objectStore('meta').get(LAST_EXPORT)) ?? null
    ),
    setLastExport: (ms) => write('meta', (meta) => meta.put(ms, LAST_EXPORT)),
  };
}
