/**
 * Cache in-memory berbatas ukuran (LRU ringan + TTL) di proses Node.js
 * untuk memangkas round-trip berulang ke Turso jarak jauh (Tokyo ~450ms/RTT).
 * Disimpan di globalThis agar tidak menggandakan instans saat HMR dev.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_ENTRIES = 500;

const globalCache = globalThis as unknown as {
  __kompresServerCache?: Map<string, CacheEntry<unknown>>;
  __kompresInFlight?: Map<string, Promise<unknown>>;
};

function getStore(): Map<string, CacheEntry<unknown>> {
  if (!globalCache.__kompresServerCache) {
    globalCache.__kompresServerCache = new Map();
  }
  return globalCache.__kompresServerCache;
}

function getInFlight(): Map<string, Promise<unknown>> {
  if (!globalCache.__kompresInFlight) {
    globalCache.__kompresInFlight = new Map();
  }
  return globalCache.__kompresInFlight;
}

export function getCached<T>(key: string): T | undefined {
  const store = getStore();
  const entry = store.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return undefined;
  }
  // Refresh urutan LRU
  store.delete(key);
  store.set(key, entry);
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number): void {
  const store = getStore();
  if (store.has(key)) {
    store.delete(key);
  } else if (store.size >= MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function isWorkersRuntime(): boolean {
  if (Symbol.for('__cloudflare-context__') in globalThis) return true;
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  return nav?.userAgent === 'Cloudflare-Workers';
}

/**
 * Mengambil data dari cache atau menjalankan loader.
 * Deduplikasi promise in-flight hanya aktif di Node.js; di Cloudflare Workers
 * promise pending tidak boleh dibagikan lintas request context.
 */
export async function cachedQuery<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const hit = getCached<T>(key);
  if (hit !== undefined) return hit;

  if (isWorkersRuntime()) {
    const value = await loader();
    setCached(key, value, ttlMs);
    return value;
  }

  const inFlight = getInFlight();
  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;

  const promise = loader()
    .then((value) => {
      setCached(key, value, ttlMs);
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function invalidateCache(key: string): void {
  getStore().delete(key);
}

export function invalidateCacheByPrefix(prefix: string): void {
  const store = getStore();
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
