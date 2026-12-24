interface Bucket {
  timestamps: number[];
}

interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

const buckets = new Map<string, Bucket>();

function getRateLimitKv(): KvLike | null {
  const g = globalThis as unknown as {
    RATE_LIMIT_KV?: KvLike;
    [key: symbol]: { env?: { RATE_LIMIT_KV?: KvLike } } | undefined;
  };
  if (g.RATE_LIMIT_KV && typeof g.RATE_LIMIT_KV.get === 'function') {
    return g.RATE_LIMIT_KV;
  }
  const cfCtx = g[Symbol.for('__cloudflare-context__')];
  const ctxKv = cfCtx?.env?.RATE_LIMIT_KV;
  if (ctxKv && typeof ctxKv.get === 'function') {
    return ctxKv;
  }
  return null;
}

/**
 * Rate limiter in-memory per proses (fallback lokal/Node).
 * Login: 10 percobaan / menit / IP.
 * Laporan: 20 / jam / akun.
 * Unggah: 30 / jam / akun.
 * Untuk konsistensi lintas isolate di Cloudflare Workers, gunakan checkRateLimitAsync()
 * dengan binding Workers KV `RATE_LIMIT_KV` di wrangler.jsonc.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);

  // Bersihkan entri usang secara berkala agar memori tidak membengkak
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      const latest = b.timestamps[b.timestamps.length - 1] ?? 0;
      if (latest <= cutoff) buckets.delete(k);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Rate limiter lintas isolate untuk Cloudflare Workers (memakai binding KV `RATE_LIMIT_KV` jika tersedia).
 * Otomatis jatuh kembali ke checkRateLimit() in-memory saat berjalan lokal.
 */
export async function checkRateLimitAsync(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const kv = getRateLimitKv();
  if (!kv) return checkRateLimit(key, limit, windowMs);

  const now = Date.now();
  const cutoff = now - windowMs;
  const kvKey = `rl:${key}`;

  try {
    const raw = await kv.get(kvKey);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const timestamps = Array.isArray(parsed)
      ? parsed.filter((ts): ts is number => typeof ts === 'number' && ts > cutoff)
      : [];

    if (timestamps.length >= limit) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    timestamps.push(now);
    const ttlSeconds = Math.max(60, Math.ceil(windowMs / 1000) + 10);
    await kv.put(kvKey, JSON.stringify(timestamps), { expirationTtl: ttlSeconds });

    return {
      allowed: true,
      remaining: Math.max(0, limit - timestamps.length),
      retryAfterSeconds: 0,
    };
  } catch {
    return checkRateLimit(key, limit, windowMs);
  }
}

export function getClientIp(request: Request): string {
  // Header otoritatif dari Cloudflare Workers (tidak bisa dipalsukan klien)
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}
