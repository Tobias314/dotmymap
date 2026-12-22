import type { ControlPoint } from '../geo/calibration';

export interface SavedMap {
  id: string;
  name: string;
  created: number;
  width: number;
  height: number;
  points: ControlPoint[];
  thumbnail: Blob;
}

// Photos live in their own store, so listing maps doesn't load them.
const MAPS = 'maps';
const PHOTOS = 'photos';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('dotmymap', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(MAPS, { keyPath: 'id' });
      req.result.createObjectStore(PHOTOS);
    };
    req.onsuccess = () => {
      const db = req.result;
      const reset = () => (opening = null);
      db.onclose = reset;
      db.onversionchange = () => {
        db.close();
        reset();
      };
      resolve(db);
    };
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

/** Runs `work` in one transaction and resolves once it has been committed. */
async function tx<T>(stores: string[], mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = work(t);
    t.oncomplete = () => resolve(req?.result as T);
    t.onabort = () => reject(t.error ?? new Error('Storage failed'));
  });
}

export async function listMaps(): Promise<SavedMap[]> {
  const maps = await tx<SavedMap[]>([MAPS], 'readonly', (t) => t.objectStore(MAPS).getAll());
  return maps.sort((a, b) => b.created - a.created);
}

export function getMap(id: string): Promise<SavedMap | undefined> {
  return tx<SavedMap | undefined>([MAPS], 'readonly', (t) => t.objectStore(MAPS).get(id));
}

export function getPhoto(id: string): Promise<Blob | undefined> {
  return tx<Blob | undefined>([PHOTOS], 'readonly', (t) => t.objectStore(PHOTOS).get(id));
}

export async function addMap(map: SavedMap, photo: Blob): Promise<void> {
  await tx([MAPS, PHOTOS], 'readwrite', (t) => {
    t.objectStore(MAPS).add(map);
    t.objectStore(PHOTOS).add(photo, map.id);
  });
}

export async function saveMap(map: SavedMap): Promise<void> {
  await tx([MAPS], 'readwrite', (t) => {
    t.objectStore(MAPS).put(map);
  });
}

export async function deleteMap(id: string): Promise<void> {
  await tx([MAPS, PHOTOS], 'readwrite', (t) => {
    t.objectStore(MAPS).delete(id);
    t.objectStore(PHOTOS).delete(id);
  });
}
