import type { PixlDocument } from '../../types';
import {
  buildPxfArchive,
  restoreDocumentFromPxfArchive,
  type PxfArchive,
} from './pxfFormat';

const DB_NAME = 'pixlforge-local-db';
const DB_VERSION = 1;
const AUTOSAVE_STORE = 'autosaves';
const LAST_PROJECT_KEY = 'last-project';

interface AutosaveRecord {
  id: string;
  savedAt: number;
  archive: PxfArchive;
}

export interface LocalStorageReport {
  indexedDbSupported: boolean;
  opfsSupported: boolean;
  autosaveCount: number;
  estimatedUsageBytes: number | null;
}

let pendingTimer: number | null = null;
let pendingDocGetter: (() => PixlDocument | undefined) | null = null;
let activeSaveChain: Promise<void> = Promise.resolve();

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

function writeAutosaveRecord(record: AutosaveRecord): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();

  const run = async () => {
    try {
      const db = await openLocalDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(AUTOSAVE_STORE, 'readwrite');
        tx.objectStore(AUTOSAVE_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore storage quota or sandbox restrictions silently
    }
  };

  activeSaveChain = activeSaveChain.then(run, run);
  return activeSaveChain;
}

/**
 * Serializes the active project synchronously (safe for beforeunload/pagehide)
 * and persists it into local IndexedDB.
 */
export function saveLastProjectAutosave(doc: PixlDocument): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  try {
    const archive = buildPxfArchive(doc, doc.dirty);
    const record: AutosaveRecord = {
      id: LAST_PROJECT_KEY,
      savedAt: archive.savedAt,
      archive,
    };
    return writeAutosaveRecord(record);
  } catch {
    return Promise.resolve();
  }
}

export function scheduleLastProjectAutosave(
  getDoc: () => PixlDocument | undefined,
  delayMs = 800
): void {
  pendingDocGetter = getDoc;
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
  }
  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    const getter = pendingDocGetter;
    pendingDocGetter = null;
    const doc = getter?.();
    if (doc) {
      void saveLastProjectAutosave(doc);
    }
  }, delayMs);
}

export function flushPendingAutosave(fallbackDoc?: PixlDocument): void {
  const getter = pendingDocGetter;
  const hadPending = pendingTimer !== null || getter !== null;
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingDocGetter = null;

  const doc = getter?.() ?? (hadPending ? fallbackDoc : undefined);
  if (doc) {
    void saveLastProjectAutosave(doc);
  }
}

export function cancelPendingAutosave(): void {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingDocGetter = null;
}

export async function loadLastProjectAutosave(): Promise<{ doc: PixlDocument; savedAt: number } | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openLocalDb();
    const record = await new Promise<AutosaveRecord | undefined>((resolve) => {
      const tx = db.transaction(AUTOSAVE_STORE, 'readonly');
      const req = tx.objectStore(AUTOSAVE_STORE).get(LAST_PROJECT_KEY);
      req.onsuccess = () => resolve(req.result as AutosaveRecord | undefined);
      req.onerror = () => resolve(undefined);
    });
    db.close();

    if (!record || !record.archive) return null;
    const doc = await restoreDocumentFromPxfArchive(record.archive, {
      name: record.archive.document.name,
      preserveId: true,
      preserveDirty: true,
    });
    return { doc, savedAt: record.savedAt };
  } catch {
    return null;
  }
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
  cancelPendingAutosave();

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
