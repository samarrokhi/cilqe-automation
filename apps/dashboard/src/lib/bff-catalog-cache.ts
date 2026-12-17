export interface BffCachedResponse {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
}

interface CacheRecord {
  readonly expiresAt: number;
  readonly value: BffCachedResponse;
}

const CATALOG_META_TTL_MS = 30 * 60 * 1000;
const CATALOG_QUERY_TTL_MS = 10 * 60 * 1000;
const MAX_BFF_CACHE_ENTRIES = 400;

const responseCache = new Map<string, CacheRecord>();
const inFlightRequests = new Map<string, Promise<BffCachedResponse>>();

export function getCatalogBffCachePolicy(
  method: string,
  pathSegments: readonly string[],
): { ttlMs: number } | null {
  const upperMethod = method.toUpperCase();
  if (pathSegments[0] !== 'providers' || pathSegments.length < 3) {
    return null;
  }

  // POST /providers/:provider/products/resolve
  if (
    upperMethod === 'POST' &&
    pathSegments.length === 4 &&
    pathSegments[2] === 'products' &&
    pathSegments[3] === 'resolve'
  ) {
    return { ttlMs: CATALOG_QUERY_TTL_MS };
  }

  if (pathSegments[2] !== 'catalogs') {
    return null;
  }

  // GET /providers/:provider/catalogs or /providers/:provider/catalogs/:catalogUid
  if (upperMethod === 'GET' && (pathSegments.length === 3 || pathSegments.length === 4)) {
    return { ttlMs: CATALOG_META_TTL_MS };
  }

  // POST /providers/:provider/catalogs/:catalogUid/search, /hydrate-families, or /family-variants
  if (
    upperMethod === 'POST' &&
    pathSegments.length === 5 &&
    (pathSegments[4] === 'search' ||
      pathSegments[4] === 'hydrate-families' ||
      pathSegments[4] === 'family-variants')
  ) {
    return { ttlMs: CATALOG_QUERY_TTL_MS };
  }

  return null;
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function buildBffCacheKey(
  method: string,
  joinedPath: string,
  search: string,
  rawBody?: string,
): string {
  let normalizedBody = '';
  if (rawBody && rawBody.trim().length > 0) {
    try {
      normalizedBody = JSON.stringify(canonicalizeValue(JSON.parse(rawBody)));
    } catch {
      normalizedBody = rawBody.trim();
    }
  }
  return `${method.toUpperCase()}::${joinedPath}${search}::${normalizedBody}`;
}

export async function fetchWithBffCache(
  cacheKey: string,
  ttlMs: number,
  fetcher: () => Promise<BffCachedResponse>,
): Promise<{ entry: BffCachedResponse; cacheStatus: 'HIT' | 'MISS' }> {
  const cached = responseCache.get(cacheKey);
  if (cached) {
    if (Date.now() <= cached.expiresAt) {
      return { entry: cached.value, cacheStatus: 'HIT' };
    }
    responseCache.delete(cacheKey);
  }

  const existingInFlight = inFlightRequests.get(cacheKey);
  if (existingInFlight) {
    const entry = await existingInFlight;
    return { entry, cacheStatus: 'HIT' };
  }

  const promise = (async () => {
    const res = await fetcher();
    if (res.status === 200) {
      if (responseCache.size >= MAX_BFF_CACHE_ENTRIES) {
        const oldestKey = responseCache.keys().next().value;
        if (oldestKey !== undefined) {
          responseCache.delete(oldestKey);
        }
      }
      responseCache.set(cacheKey, {
        expiresAt: Date.now() + ttlMs,
        value: res,
      });
    }
    return res;
  })();

  inFlightRequests.set(cacheKey, promise);
  try {
    const entry = await promise;
    return { entry, cacheStatus: 'MISS' };
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}
