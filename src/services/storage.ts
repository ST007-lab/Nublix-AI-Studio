import type { CreativeProject, ExportRecord, MediaAsset, UserProfile } from '../types/studio';

const DB_NAME = 'nublix_ai_studio_db';
const DB_VERSION = 1;

const STORE_PROJECTS = 'projects';
const STORE_MEDIA_META = 'media_meta';
const STORE_MEDIA_BLOBS = 'media_blobs';
const STORE_EXPORTS = 'exports';
const STORE_META = 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA_META)) {
        db.createObjectStore(STORE_MEDIA_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA_BLOBS)) {
        db.createObjectStore(STORE_MEDIA_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_EXPORTS)) {
        db.createObjectStore(STORE_EXPORTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

export async function saveProjectsToDb(projects: CreativeProject[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.clear();
    for (const p of projects) {
      store.put(p);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadProjectsFromDb(): Promise<CreativeProject[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as CreativeProject[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveMediaAssetWithBlob(asset: MediaAsset, blob?: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_MEDIA_META, STORE_MEDIA_BLOBS], 'readwrite');
    // Store metadata without ephemeral blob: URL
    const serializableMeta: MediaAsset = {
      ...asset,
      url: asset.url.startsWith('blob:') ? '' : asset.url,
      storedInDb: Boolean(blob),
    };
    tx.objectStore(STORE_MEDIA_META).put(serializableMeta);
    if (blob) {
      tx.objectStore(STORE_MEDIA_BLOBS).put({ id: asset.id, blob });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllMediaFromDb(): Promise<MediaAsset[]> {
  try {
    const db = await openDb();
    const metas = await new Promise<MediaAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_META, 'readonly');
      const req = tx.objectStore(STORE_MEDIA_META).getAll();
      req.onsuccess = () => resolve((req.result as MediaAsset[]) || []);
      req.onerror = () => reject(req.error);
    });

    const hydrated: MediaAsset[] = [];
    for (const meta of metas) {
      if (meta.storedInDb) {
        const blobRec = await new Promise<{ id: string; blob: Blob } | undefined>((resolve) => {
          const tx = db.transaction(STORE_MEDIA_BLOBS, 'readonly');
          const req = tx.objectStore(STORE_MEDIA_BLOBS).get(meta.id);
          req.onsuccess = () => resolve(req.result as { id: string; blob: Blob } | undefined);
          req.onerror = () => resolve(undefined);
        });
        if (blobRec?.blob) {
          hydrated.push({
            ...meta,
            url: URL.createObjectURL(blobRec.blob),
          });
        }
      } else if (meta.url) {
        hydrated.push(meta);
      }
    }
    return hydrated;
  } catch {
    return [];
  }
}

export async function deleteMediaFromDb(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_MEDIA_META, STORE_MEDIA_BLOBS], 'readwrite');
    tx.objectStore(STORE_MEDIA_META).delete(id);
    tx.objectStore(STORE_MEDIA_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveExportRecord(record: ExportRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_EXPORTS, 'readwrite');
    const clean: ExportRecord = { ...record, downloadUrl: undefined };
    tx.objectStore(STORE_EXPORTS).put(clean);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadExportRecords(): Promise<ExportRecord[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_EXPORTS, 'readonly');
      const req = tx.objectStore(STORE_EXPORTS).getAll();
      req.onsuccess = () => resolve(((req.result as ExportRecord[]) || []).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key: 'profile', value: profile });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadUserProfile(): Promise<UserProfile | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('profile');
      req.onsuccess = () => resolve((req.result as { value?: UserProfile } | undefined)?.value ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function getStorageUsage(): Promise<{ usedBytes: number; quotaBytes: number; blobCount: number }> {
  let blobCount = 0;
  let trackedBytes = 0;
  try {
    const db = await openDb();
    const blobs = await new Promise<Array<{ id: string; blob: Blob }>>((resolve) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_MEDIA_BLOBS).getAll();
      req.onsuccess = () => resolve((req.result as Array<{ id: string; blob: Blob }>) || []);
      req.onerror = () => resolve([]);
    });
    blobCount = blobs.length;
    trackedBytes = blobs.reduce((acc, b) => acc + (b.blob?.size || 0), 0);
  } catch {
    // ignore
  }

  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: Math.max(trackedBytes, est.usage || 0),
        quotaBytes: est.quota || 500 * 1024 * 1024,
        blobCount,
      };
    } catch {
      // fall through
    }
  }
  return {
    usedBytes: trackedBytes,
    quotaBytes: 500 * 1024 * 1024,
    blobCount,
  };
}

export async function clearAllStudioData(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [STORE_PROJECTS, STORE_MEDIA_META, STORE_MEDIA_BLOBS, STORE_EXPORTS, STORE_META],
      'readwrite',
    );
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_MEDIA_META).clear();
    tx.objectStore(STORE_MEDIA_BLOBS).clear();
    tx.objectStore(STORE_EXPORTS).clear();
    tx.objectStore(STORE_META).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
