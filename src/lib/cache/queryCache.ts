// In-memory query cache & request deduplicator
// Prevents duplicate concurrent Supabase requests and provides sub-millisecond cache hits during navigation

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

class QueryCache {
  private cache = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, Promise<any>>();

  /**
   * Fetch with cache and deduplication
   * @param key Unique cache key (e.g. 'dashboard_metrics', 'businesses_published_page1')
   * @param fetcher Async function to fetch data if cache is cold
   * @param ttlMs Time-to-live in milliseconds (default 30 seconds)
   */
  async fetch<T>(key: string, fetcher: () => Promise<T>, ttlMs: number = 30000): Promise<T> {
    const now = Date.now();
    const cached = this.cache.get(key);

    // Return cached data if fresh
    if (cached && cached.expiresAt > now) {
      return cached.data as T;
    }

    // Deduplicate concurrent in-flight requests for the exact same key
    if (this.inFlight.has(key)) {
      return this.inFlight.get(key) as Promise<T>;
    }

    const promise = fetcher()
      .then((data) => {
        this.cache.set(key, {
          data,
          timestamp: Date.now(),
          expiresAt: Date.now() + ttlMs,
        });
        return data;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  /**
   * Synchronously get cached data if available (even if stale) for optimistic UI
   */
  getImmediate<T>(key: string): T | undefined {
    return this.cache.get(key)?.data as T | undefined;
  }

  /**
   * Invalidate a single key or pattern prefix
   */
  invalidate(keyOrPrefix: string): void {
    for (const key of this.cache.keys()) {
      if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    this.inFlight.clear();
  }
}

export const queryCache = new QueryCache();
