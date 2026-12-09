const DB_NAME = "emojilive-stage-media";
const STORE_NAME = "media";
const RECORD_KEY = "background";

export type StageMediaItem = {
  id: string;
  blob: Blob;
  name: string;
  kind: "image" | "video";
};

export type StageMedia = {
  items: StageMediaItem[];
  enabled: boolean;
  slideSeconds: number;
};

function normalizeRecord(value: unknown): StageMedia | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<StageMedia> & Partial<StageMediaItem>;
  if (Array.isArray(raw.items)) {
    const items = raw.items.filter((item): item is StageMediaItem =>
      !!item && typeof item.id === "string" && item.blob instanceof Blob
      && typeof item.name === "string" && (item.kind === "image" || item.kind === "video"),
    );
    if (!items.length) return undefined;
    const seconds = Number(raw.slideSeconds);
    return {
      items,
      enabled: raw.enabled !== false,
      slideSeconds: Number.isFinite(seconds) ? Math.max(4, Math.min(30, seconds)) : 8,
    };
  }

  // Keep media saved by the original single-background version.
  if (raw.blob instanceof Blob && typeof raw.name === "string"
    && (raw.kind === "image" || raw.kind === "video")) {
    return {
      items: [{ id: "legacy-background", blob: raw.blob, name: raw.name, kind: raw.kind }],
      enabled: raw.enabled !== false,
      slideSeconds: 8,
    };
  }
  return undefined;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support local media storage."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Couldn't open local media storage."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason: Error) => void) => void,
): Promise<T> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    run(store, resolve, reject);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Couldn't save the Stage media."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("The Stage media change was canceled."));
    };
  });
}

export function readStageMedia(): Promise<StageMedia | undefined> {
  return withStore<StageMedia | undefined>("readonly", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => resolve(normalizeRecord(request.result));
    request.onerror = () => reject(new Error("Couldn't read the saved Stage media."));
  });
}

export function saveStageMedia(files: File[]): Promise<void> {
  return withStore<void>("readwrite", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => {
      const previous = normalizeRecord(request.result);
      const added: StageMediaItem[] = files.map((file, index) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${index}`,
        blob: file,
        name: file.name,
        kind: file.type.startsWith("video/") ? "video" : "image",
      }));
      const next: StageMedia = {
        items: [...(previous?.items ?? []), ...added],
        enabled: true,
        slideSeconds: previous?.slideSeconds ?? 8,
      };
      const update = store.put(next, RECORD_KEY);
      update.onsuccess = () => resolve();
      update.onerror = () => reject(new Error("Couldn't save these files on the device."));
    };
    request.onerror = () => reject(new Error("Couldn't read the existing Stage playlist."));
  });
}

export function updateStageMediaEnabled(enabled: boolean): Promise<void> {
  return withStore<void>("readwrite", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => {
      const media = normalizeRecord(request.result);
      if (!media) {
        resolve();
        return;
      }
      const update = store.put({ ...media, enabled }, RECORD_KEY);
      update.onsuccess = () => resolve();
      update.onerror = () => reject(new Error("Couldn't update the Stage background."));
    };
    request.onerror = () => reject(new Error("Couldn't read the saved Stage media."));
  });
}

export function updateStageSlideSeconds(slideSeconds: number): Promise<void> {
  return withStore<void>("readwrite", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => {
      const media = normalizeRecord(request.result);
      if (!media) {
        resolve();
        return;
      }
      const update = store.put({ ...media, slideSeconds }, RECORD_KEY);
      update.onsuccess = () => resolve();
      update.onerror = () => reject(new Error("Couldn't update the slide duration."));
    };
    request.onerror = () => reject(new Error("Couldn't read the saved Stage playlist."));
  });
}

export function removeStageMediaItem(id: string): Promise<void> {
  return withStore<void>("readwrite", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => {
      const media = normalizeRecord(request.result);
      if (!media) {
        resolve();
        return;
      }
      const items = media.items.filter((item) => item.id !== id);
      if (!items.length) {
        const deletion = store.delete(RECORD_KEY);
        deletion.onsuccess = () => resolve();
        deletion.onerror = () => reject(new Error("Couldn't remove the Stage playlist."));
        return;
      }
      const update = store.put({ ...media, items }, RECORD_KEY);
      update.onsuccess = () => resolve();
      update.onerror = () => reject(new Error("Couldn't remove this Stage item."));
    };
    request.onerror = () => reject(new Error("Couldn't read the saved Stage playlist."));
  });
}

export function clearStageMedia(): Promise<void> {
  return withStore<void>("readwrite", (store, resolve, reject) => {
    const request = store.delete(RECORD_KEY);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(new Error("Couldn't remove the saved Stage media."));
  });
}
