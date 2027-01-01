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

const WAIT = 2000;

// `onWaiting` is called when another window still uses an older database. Opening
// then completes by itself once that window is closed.
export async function openStore(name = 'journal-positif', onWaiting = () => {}) {
  async function connect() {
    const request = indexedDB.open(name, 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) {
        request.result.createObjectStore('entries', { keyPath: 'id' });
        request.result.createObjectStore('meta');
      }
      request.result.createObjectStore('goals', { keyPath: 'id' });
    };
    // A request queued behind a blocked one gets no event, hence the timer.
    request.onblocked = onWaiting;
    const timer = setTimeout(onWaiting, WAIT);
    let connection;
    try {
      connection = await result(request);
    } finally {
      clearTimeout(timer);
    }
    // Lets a future version of the app upgrade the database.
    connection.onversionchange = () => connection.close();
    return connection;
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

    allGoals: () => read('goals', (goals) => goals.getAll()),
    putGoal: (goal) => write('goals', (goals) => goals.put(goal)),
    removeGoal: (id) => write('goals', (goals) => goals.delete(id)),

    // All or nothing: one transaction covers moments and goals.
    async importAll(incoming) {
      const names = ['entries', 'goals'];
      const tx = await transaction(names, 'readwrite');
      const done = committed(tx);
      for (const storeName of names) {
        const target = tx.objectStore(storeName);
        const existing = target.getAll();
        existing.onsuccess = () => {
          for (const item of mergeEntries(existing.result, incoming[storeName])) target.put(item);
        };
      }
      await done;
    },

    getLastExport: async () => (
      await read('meta', (meta) => meta.get(LAST_EXPORT)) ?? null
    ),
    setLastExport: (ms) => write('meta', (meta) => meta.put(ms, LAST_EXPORT)),
  };
}
