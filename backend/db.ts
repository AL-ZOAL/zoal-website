import { Pool } from 'pg';
import { pgSslOptions } from './pg_tls.ts';

// Shared read-only pool for public data routes. Opening a new client per request
// paid a full TLS + auth handshake (about 1-3s) on every storefront load.
let readPool: Pool | null = null;

export function getReadPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!readPool) {
    readPool = new Pool({
      connectionString,
      ssl: pgSslOptions(),
      max: 6,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      query_timeout: 5_000,
      keepAlive: true
    });
    readPool.on('error', (err: any) => {
      console.warn('⚠️ DB read pool idle error:', err.message || err);
    });
  }
  return readPool;
}

// Returns null when the database is not configured or the query fails, so the
// caller can fall back to static data.
export async function queryRead<T = any>(sql: string, params: any[] = []): Promise<T[] | null> {
  const pool = getReadPool();
  if (!pool) return null;
  try {
    const result = await pool.query(sql, params);
    return result.rows as T[];
  } catch (err: any) {
    console.warn('⚠️ DB read query failed:', err.message || err);
    return null;
  }
}

interface CacheEntry {
  value: any;
  at: number;
  refreshing?: Promise<any>;
}

const jsonCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 100;

/**
 * Cached JSON read with stale-while-revalidate.
 * - Fresh for ttlMs.
 * - Between ttlMs and ttlMs + staleMs the old value is served and refreshed in the background.
 * - After that, the loader is awaited.
 * Concurrent misses share one loader call.
 */
export async function getCachedJson<T>(
  key: string,
  ttlMs: number,
  staleMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const entry = jsonCache.get(key);
  const now = Date.now();

  if (entry) {
    const age = now - entry.at;
    if (age < ttlMs) return entry.value as T;
    if (age < ttlMs + staleMs) {
      if (!entry.refreshing) {
        entry.refreshing = loader()
          .then((value) => {
            jsonCache.set(key, { value, at: Date.now() });
            return value;
          })
          .catch(() => entry.value)
          .finally(() => {
            const latest = jsonCache.get(key);
            if (latest) latest.refreshing = undefined;
          });
      }
      return entry.value as T;
    }
  }

  if (entry?.refreshing) return entry.refreshing as Promise<T>;

  const loading = loader()
    .then((value) => {
      setCachedJson(key, value);
      return value;
    })
    .finally(() => {
      const latest = jsonCache.get(key);
      if (latest) latest.refreshing = undefined;
    });

  jsonCache.set(key, {
    value: entry?.value,
    at: entry?.at ?? 0,
    refreshing: loading
  });
  return loading;
}

export function setCachedJson(key: string, value: any): void {
  if (jsonCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = jsonCache.keys().next().value;
    if (oldestKey) jsonCache.delete(oldestKey);
  }
  jsonCache.set(key, { value, at: Date.now() });
}

// Call after a write so the next public read shows the new data immediately.
export function invalidateCachedJson(...keys: string[]): void {
  for (const key of keys) jsonCache.delete(key);
}

export function invalidateCachePrefix(prefix: string): void {
  for (const key of Array.from(jsonCache.keys())) {
    if (key.startsWith(prefix)) jsonCache.delete(key);
  }
}
