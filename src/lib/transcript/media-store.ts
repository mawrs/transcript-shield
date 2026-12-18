import { accountScopedStorageName } from "./browser-storage-scope";

const DB_NAME_PREFIX = "shield-media";
const STORE = "files";
const DB_VERSION = 1;

function openDb(accountId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(
      accountScopedStorageName(DB_NAME_PREFIX, accountId),
      DB_VERSION,
    );
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
  });
}

export async function saveMediaFile(
  accountId: string,
  key: string,
  file: File,
): Promise<void> {
  const db = await openDb(accountId);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).put(file, key);
  });
  db.close();
}

export async function loadMediaFile(
  accountId: string,
  key: string,
): Promise<File | null> {
  const db = await openDb(accountId);
  const file = await new Promise<File | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    tx.onerror = () => reject(tx.error);
    const request = tx.objectStore(STORE).get(key);
    request.onsuccess = () =>
      resolve((request.result as File | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return file;
}

export async function deleteMediaFile(
  accountId: string,
  key: string,
): Promise<void> {
  const db = await openDb(accountId);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).delete(key);
  });
  db.close();
}

export async function deleteMediaFiles(
  accountId: string,
  keys: string[],
): Promise<void> {
  const uniqueKeys = [...new Set(keys.filter(Boolean))];
  if (uniqueKeys.length === 0 || typeof indexedDB === "undefined") return;
  const db = await openDb(accountId);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error ?? new Error("Media deletion transaction aborted"));
      const store = tx.objectStore(STORE);
      for (const key of uniqueKeys) store.delete(key);
    });
  } finally {
    db.close();
  }
}

export function mediaStorageKey(sessionId: string) {
  return `media:${sessionId}`;
}
