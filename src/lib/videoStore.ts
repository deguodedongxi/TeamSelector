import { useEffect, useState } from "react";

// The intro video file lives in IndexedDB: it is far too large for
// localStorage, survives reloads and is readable from every window of the app.
const DB = "pitch-lotterie";
const STORE = "files";
const KEY = "intro-video";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveVideo = (file: Blob) => run("readwrite", (s) => s.put(file, KEY)).then(() => undefined);
export const clearVideo = () => run("readwrite", (s) => s.delete(KEY)).then(() => undefined);
export const loadVideo = () => run<Blob | undefined>("readonly", (s) => s.get(KEY));

/**
 * Object URL of the stored video. `rev` is the revision from the settings;
 * pass null when no file is configured.
 */
export function useVideoFile(rev: number | null): { url: string | null; missing: boolean } {
  const [state, setState] = useState<{ url: string | null; missing: boolean }>({ url: null, missing: false });
  useEffect(() => {
    if (rev === null) {
      setState({ url: null, missing: false });
      return;
    }
    let url: string | null = null;
    let cancelled = false;
    loadVideo()
      .then((blob) => {
        if (cancelled) return;
        url = blob ? URL.createObjectURL(blob) : null;
        setState({ url, missing: !blob });
      })
      .catch(() => !cancelled && setState({ url: null, missing: true }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [rev]);
  return state;
}
