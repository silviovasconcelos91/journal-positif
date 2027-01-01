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
  function connect() {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('entries', { keyPath: 'id' });
      request.result.createObjectStore('meta');
    };
    return result(request);
  }

  let db = await connect();

  // Phones can drop the connection while the app is in the background.
  async function transaction(storeName, mode) {
    try {
      return db.transaction(storeName, mode);
    } catch (error) {
      if (error.name !== 'InvalidStateError') throw error;
      db = await connect();
      return db.transaction(storeName, mode);
    }
  }

  async function read(storeName, action) {
    return result(action((await transaction(storeName, 'readonly')).objectStore(storeName)));
  }

  async function write(storeName, action) {
    const tx = await transaction(storeName, 'readwrite');
    action(tx.objectStore(storeName));
    return committed(tx);
  }

  return {
    all: () => read('entries', (entries) => entries.getAll()),
    put: (entry) => write('entries', (entries) => entries.put(entry)),
    remove: (id) => write('entries', (entries) => entries.delete(id)),

    async importEntries(incoming) {
      const tx = await transaction('entries', 'readwrite');
      const done = committed(tx);
      const entries = tx.objectStore('entries');
      const existing = entries.getAll();
      let merged;
      existing.onsuccess = () => {
        merged = mergeEntries(existing.result, incoming);
        for (const entry of merged) entries.put(entry);
      };
      await done;
      return merged;
    },

    getLastExport: async () => (
      await read('meta', (meta) => meta.get(LAST_EXPORT)) ?? null
    ),
    setLastExport: (ms) => write('meta', (meta) => meta.put(ms, LAST_EXPORT)),
  };
}
