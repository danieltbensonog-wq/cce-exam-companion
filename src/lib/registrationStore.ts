const DB_NAME = 'cce-exam-companion';
const STORE = 'preferences';
const KEY = 'registrationNumber';

let fallback: string | null = null;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB error'));
  });
}

export async function getSavedRegistrationNumber(): Promise<string | null> {
  try {
    const db = await openDatabase();
    return await new Promise<string | null>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readonly');
      const request = transaction.objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve((request.result as string | undefined) || null);
      request.onerror = () => reject(request.error || new Error('Read failed'));
      transaction.oncomplete = () => db.close();
    });
  } catch {
    return fallback;
  }
}

export async function saveRegistrationNumber(value: string): Promise<void> {
  const normalized = value.trim().toUpperCase();
  fallback = normalized;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(normalized, KEY);
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error || new Error('Write failed'));
    });
  } catch {
    // In-memory fallback keeps the preference for this session only.
  }
}

export async function clearRegistrationNumber(): Promise<void> {
  fallback = null;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).delete(KEY);
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error || new Error('Delete failed'));
    });
  } catch {
    // Already cleared in memory.
  }
}
