const DB_NAME = "emojilive-stage-audio";
const STORE_NAME = "playlists";
const RECORD_KEY = "stage-music";

export type StageAudioTrack = {
  id: string;
  blob: Blob;
  name: string;
};

export type StageAudioPlaylist = {
  tracks: StageAudioTrack[];
};

function normalizePlaylist(value: unknown): StageAudioPlaylist | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<StageAudioPlaylist>;
  if (!Array.isArray(raw.tracks)) return undefined;
  const tracks = raw.tracks.filter((track): track is StageAudioTrack =>
    !!track && typeof track.id === "string" && track.blob instanceof Blob && typeof track.name === "string",
  );
  return tracks.length ? { tracks } : undefined;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support local music storage."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Couldn't open local music storage."));
  });
}

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason: Error) => void) => void,
): Promise<T> {
  return openDatabase().then((database) => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    run(store, resolve, reject);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Couldn't save the Stage music."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("The Stage music change was canceled."));
    };
  }));
}

export function readStageAudio(): Promise<StageAudioPlaylist | undefined> {
  return withStore("readonly", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => resolve(normalizePlaylist(request.result));
    request.onerror = () => reject(new Error("Couldn't read the saved Stage music."));
  });
}

export function saveStageAudio(files: File[]): Promise<void> {
  return withStore("readwrite", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => {
      const previous = normalizePlaylist(request.result);
      const added = files.map((file, index): StageAudioTrack => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${index}`,
        blob: file,
        name: file.name,
      }));
      const update = store.put({ tracks: [...(previous?.tracks ?? []), ...added] }, RECORD_KEY);
      update.onsuccess = () => resolve();
      update.onerror = () => reject(new Error("Couldn't save the selected music on this device."));
    };
    request.onerror = () => reject(new Error("Couldn't read the current Stage music playlist."));
  });
}

export function removeStageAudioTrack(id: string): Promise<void> {
  return withStore("readwrite", (store, resolve, reject) => {
    const request = store.get(RECORD_KEY);
    request.onsuccess = () => {
      const playlist = normalizePlaylist(request.result);
      const tracks = playlist?.tracks.filter((track) => track.id !== id) ?? [];
      const update = tracks.length
        ? store.put({ tracks }, RECORD_KEY)
        : store.delete(RECORD_KEY);
      update.onsuccess = () => resolve();
      update.onerror = () => reject(new Error("Couldn't remove this music track."));
    };
    request.onerror = () => reject(new Error("Couldn't read the saved Stage music."));
  });
}
