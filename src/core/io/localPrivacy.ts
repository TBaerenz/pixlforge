const DB_NAME = 'pixlforge-local-db';
const DB_VERSION = 1;
const AUTOSAVE_STORE = 'autosaves';

export interface LocalStorageReport {
  indexedDbSupported: boolean;
  opfsSupported: boolean;
  autosaveCount: number;
  estimatedUsageBytes: number | null;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        db.createObjectStore(AUTOSAVE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getLocalStorageReport(): Promise<LocalStorageReport> {
  let autosaveCount = 0;
  const indexedDbSupported = typeof indexedDB !== 'undefined';
  const opfsSupported = typeof navigator !== 'undefined' && 'storage' in navigator && 'getDirectory' in navigator.storage;

  if (indexedDbSupported) {
    try {
      const db = await openLocalDb();
      autosaveCount = await new Promise<number>((resolve) => {
        const tx = db.transaction(AUTOSAVE_STORE, 'readonly');
        const countReq = tx.objectStore(AUTOSAVE_STORE).count();
        countReq.onsuccess = () => resolve(countReq.result);
        countReq.onerror = () => resolve(0);
      });
      db.close();
    } catch {
      autosaveCount = 0;
    }
  }

  let estimatedUsageBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      estimatedUsageBytes = est.usage ?? null;
    } catch {
      estimatedUsageBytes = null;
    }
  }

  return {
    indexedDbSupported,
    opfsSupported,
    autosaveCount,
    estimatedUsageBytes,
  };
}

/**
 * Deletes ALL local browser data created by PixlForge (IndexedDB, OPFS, localStorage, sessionStorage).
 */
export async function wipeAllLocalBrowserData(): Promise<void> {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  if (typeof indexedDB !== 'undefined') {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.getDirectory) {
    try {
      const root = await navigator.storage.getDirectory();
      const entries = (root as unknown as { values?: () => AsyncIterable<{ name: string }> }).values?.();
      if (entries) {
        for await (const entry of entries) {
          await root.removeEntry(entry.name, { recursive: true });
        }
      }
    } catch {
      // OPFS may be unavailable in some sandboxes
    }
  }
}
