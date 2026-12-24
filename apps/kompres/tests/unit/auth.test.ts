import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  normalizeLoginIdentifier,
  verifyPassword,
} from '@perisai/auth';

describe('@perisai/auth', () => {
  it('menghasilkan dan memverifikasi format pbkdf2$10000$sha256$salt:key', async () => {
    const hashed = await hashPassword('RahasiaPerisai2026');
    expect(hashed.startsWith('pbkdf2$10000$sha256$')).toBe(true);

    const ok = await verifyPassword('RahasiaPerisai2026', hashed);
    expect(ok).toEqual({ valid: true, needsRehash: false });

    const wrong = await verifyPassword('SalahBanget', hashed);
    expect(wrong).toEqual({ valid: false, needsRehash: false });
  });

  it('mendukung format legacy <saltHex>:<keyHex> tanpa rehash agar kompatibel PSDM/CMS', async () => {
    const modern = await hashPassword('KataSandiLama');
    const legacy = modern.replace('pbkdf2$10000$sha256$', '');

    const res = await verifyPassword('KataSandiLama', legacy);
    expect(res).toEqual({ valid: true, needsRehash: false });
  });

  it('mendukung format legacy SHA-256 64 hex dan menandai needsRehash', async () => {
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sandi-sha256')),
    );
    const sha256Hex = Array.from(digest)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const res = await verifyPassword('sandi-sha256', sha256Hex);
    expect(res).toEqual({ valid: true, needsRehash: true });
  });

  it('menormalisasi PRN (hapus spasi + kapital) dan email (lowercase)', () => {
    expect(normalizeLoginIdentifier('  prn 0238 ')).toEqual({
      type: 'prn',
      value: 'PRN0238',
    });
    expect(normalizeLoginIdentifier('  User.Test@UMI.ac.id ')).toEqual({
      type: 'email',
      value: 'user.test@umi.ac.id',
    });
  });
});
