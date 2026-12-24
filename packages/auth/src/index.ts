import bcrypt from 'bcryptjs';

export const APP_SCOPE = 'kompres' as const;
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const DEFAULT_SESSION_COOKIE = 'kompres_session_id';

const PBKDF2_ITERATIONS = 10_000;
const PBKDF2_KEY_BITS = 256;
const SALT_BYTES = 16;

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const buffer = new ArrayBuffer(hex.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function derivePbkdf2(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  keyBits: number,
): Promise<Uint8Array> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    keyMaterial,
    keyBits,
  );
  return new Uint8Array(bits);
}

async function verifyPbkdf2Candidate(
  password: string,
  saltHex: string,
  expectedKeyHex: string,
  iterations: number,
): Promise<boolean> {
  const expectedKey = hexToBytes(expectedKeyHex);
  if (!expectedKey || expectedKey.length === 0) return false;
  const keyBits = expectedKey.length * 8;

  // Prioritas 1: salt dalam bentuk bytes mentah dari hex (standar WebCrypto/Workers)
  const saltBytes = hexToBytes(saltHex);
  if (saltBytes) {
    const derived = await derivePbkdf2(password, saltBytes, iterations, keyBits);
    if (constantTimeEqual(derived, expectedKey)) return true;
  }

  // Fallback kompatibilitas legacy: salt string UTF-8
  const saltUtf8 = encoder.encode(saltHex);
  const utf8Buf = new ArrayBuffer(saltUtf8.byteLength);
  new Uint8Array(utf8Buf).set(saltUtf8);
  const derivedUtf8 = await derivePbkdf2(password, new Uint8Array(utf8Buf), iterations, keyBits);
  return constantTimeEqual(derivedUtf8, expectedKey);
}

/** Format baku: pbkdf2$10000$sha256$<saltHex>:<keyHex> */
export async function hashPassword(password: string): Promise<string> {
  const saltBuffer = new ArrayBuffer(SALT_BYTES);
  const salt = new Uint8Array(saltBuffer);
  globalThis.crypto.getRandomValues(salt);
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEY_BITS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$sha256$${bytesToHex(salt)}:${bytesToHex(derived)}`;
}

export interface PasswordVerifyResult {
  valid: boolean;
  needsRehash: boolean;
}

/**
 * Mendukung 4 format hash:
 * 1. bcrypt ($2a$ / $2b$ / $2y$) — dipakai Portal PSDM & CMS pada DB bersama (tanpa rehash)
 * 2. pbkdf2$10000$sha256$<saltHex>:<keyHex> (format Kompres)
 * 3. <saltHex>:<keyHex> (legacy PBKDF2)
 * 4. SHA-256 64 karakter hex (legacy)
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<PasswordVerifyResult> {
  const hash = storedHash.trim();
  if (!hash || !password) return { valid: false, needsRehash: false };

  // 0. Format bcrypt ($2a$, $2b$, $2y$) — jangan di-rehash agar tetap kompatibel dengan PSDM/CMS
  if (/^\$2[aby]\$\d{2}\$/.test(hash)) {
    const normalizedHash = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
    const valid = await bcrypt.compare(password, normalizedHash);
    return { valid, needsRehash: false };
  }

  // 1. Format baru: pbkdf2$<iter>$sha256$<salt>:<key>
  if (hash.startsWith('pbkdf2$')) {
    const parts = hash.split('$');
    if (parts.length !== 4) return { valid: false, needsRehash: false };
    const iterations = Number.parseInt(parts[1] ?? '', 10);
    const algo = (parts[2] ?? '').toLowerCase();
    const payload = parts[3] ?? '';
    const sep = payload.indexOf(':');
    if (!Number.isFinite(iterations) || iterations < 1 || algo !== 'sha256' || sep <= 0) {
      return { valid: false, needsRehash: false };
    }
    const saltHex = payload.slice(0, sep);
    const keyHex = payload.slice(sep + 1);
    const valid = await verifyPbkdf2Candidate(password, saltHex, keyHex, iterations);
    return { valid, needsRehash: valid && iterations < PBKDF2_ITERATIONS };
  }

  // 2. Format legacy: <saltHex>:<keyHex> (39 akun aktif di perisai-dev-psdm memakai panjang 97 = 32:64)
  // Coba 10.000 lalu 100.000 iterasi (standar WebCrypto/PSDM), dan JANGAN rehash agar kompatibel PSDM/CMS.
  const colonIdx = hash.indexOf(':');
  if (colonIdx > 0 && colonIdx < hash.length - 1) {
    const saltHex = hash.slice(0, colonIdx);
    const keyHex = hash.slice(colonIdx + 1);
    for (const iterations of [PBKDF2_ITERATIONS, 100_000]) {
      const valid = await verifyPbkdf2Candidate(password, saltHex, keyHex, iterations);
      if (valid) return { valid: true, needsRehash: false };
    }
    return { valid: false, needsRehash: false };
  }

  // 3. Format legacy: SHA-256 64 karakter hex
  if (/^[0-9a-fA-F]{64}$/.test(hash)) {
    const expected = hexToBytes(hash);
    if (!expected) return { valid: false, needsRehash: false };
    const digest = new Uint8Array(
      await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(password)),
    );
    const valid = constantTimeEqual(digest, expected);
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}

export interface NormalizedIdentifier {
  type: 'email' | 'prn';
  value: string;
}

/**
 * ID PRN (dengan atau tanpa spasi, dikapitalkan otomatis) atau email (huruf kecil).
 */
export function normalizeLoginIdentifier(raw: string): NormalizedIdentifier {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    return { type: 'email', value: trimmed.toLowerCase() };
  }
  return { type: 'prn', value: trimmed.replace(/\s+/g, '').toUpperCase() };
}

export function generateSessionId(): string {
  return globalThis.crypto.randomUUID();
}

export function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function getSessionCookieOptions(isProd: boolean) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isProd,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
