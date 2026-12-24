#!/usr/bin/env node
/**
 * Validasi kelengkapan variabel lingkungan (.env) sebelum deploy produksi
 * atau menjalankan pengembangan lokal.
 *
 * TIDAK PERNAH mencetak nilai rahasia ke stdout/stderr.
 *
 * Penggunaan:
 *   npm run deploy:check                  # cek kesiapan produksi (default)
 *   npm run deploy:check -- --mode=local  # cek kesiapan lokal
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const args = process.argv.slice(2);
const modeArg = args.find((a) => a.startsWith('--mode='));
const mode = modeArg ? modeArg.split('=')[1] : 'prod';

if (mode !== 'prod' && mode !== 'local') {
  console.error(`Mode tidak dikenal: "${mode}". Gunakan --mode=prod atau --mode=local.`);
  process.exit(2);
}

function parseDotEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8');
  const result = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    // Strip inline comments when value is not quoted
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      const hashIdx = value.indexOf(' #');
      if (hashIdx >= 0) value = value.slice(0, hashIdx).trim();
    }
    result[key] = value;
  }
  return result;
}

const rootDir = process.cwd();
const envFromFiles = {
  ...parseDotEnvFile(path.join(rootDir, '.env')),
  ...parseDotEnvFile(path.join(rootDir, '.env.local')),
};

function getEnv(key) {
  const fromProc = process.env[key];
  if (typeof fromProc === 'string' && fromProc.trim() !== '') {
    return fromProc.trim();
  }
  return (envFromFiles[key] ?? '').trim();
}

const issues = [];
const warnings = [];
const passed = [];

function check(group, key, { required = true, validate, hint } = {}) {
  const val = getEnv(key);
  if (!val) {
    if (required) {
      issues.push({ group, key, message: hint ?? 'Belum diisi.' });
    } else {
      warnings.push({ group, key, message: hint ?? 'Kosong (opsional).' });
    }
    return;
  }
  if (validate) {
    const res = validate(val);
    if (res === true || res === undefined) {
      passed.push({ group, key });
      return;
    }
    if (typeof res === 'object' && res.level === 'warn') {
      warnings.push({ group, key, message: res.message });
      passed.push({ group, key });
      return;
    }
    issues.push({ group, key, message: typeof res === 'string' ? res : 'Format tidak valid.' });
    return;
  }
  passed.push({ group, key });
}

const isProd = mode === 'prod';

// 1. Database Turso
check('Database Turso', 'TURSO_DATABASE_URL', {
  required: true,
  hint: 'Isi URL libsql:// database Turso.',
  validate: (val) => {
    if (val.includes('<nama-db>') || val.includes('<org>')) {
      return 'Masih berupa placeholder contoh.';
    }
    if (!/^libsql:\/\/|^https:\/\//.test(val)) {
      return 'Harus diawali libsql:// atau https://.';
    }
    if (isProd && /kompres-db-psdm|staging/i.test(val)) {
      return {
        level: 'warn',
        message:
          'Mengarah ke database staging/salinan (kompres-db-psdm). Pastikan ganti ke DB produksi final sebelum rilis.',
      };
    }
    return true;
  },
});

check('Database Turso', 'TURSO_AUTH_TOKEN', {
  required: true,
  hint: 'Isi token autentikasi Turso.',
  validate: (val) => (val.length < 16 ? 'Token terlalu pendek, periksa kembali.' : true),
});

// 2. Aplikasi & Domain
check('Aplikasi & Domain', 'APP_ORIGIN', {
  required: true,
  validate: (val) => {
    if (val.endsWith('/')) return 'Hapus garis miring (/) di akhir URL.';
    if (isProd) {
      if (!val.startsWith('https://')) return 'Di produksi wajib memakai https://.';
      if (/localhost|127\.0\.0\.1|example\.id/i.test(val)) {
        return 'Masih memakai alamat lokal/contoh (localhost atau example.id).';
      }
    }
    return true;
  },
});

check('Aplikasi & Domain', 'APP_DOMAIN', {
  required: isProd,
  validate: (val) => {
    if (isProd && /example\.id|localhost/i.test(val)) {
      return 'Masih memakai domain contoh (kompres.example.id). Ganti ke domain portal resmi.';
    }
    return true;
  },
});

check('Aplikasi & Domain', 'TZ', {
  required: true,
  validate: (val) =>
    val === 'Asia/Makassar'
      ? true
      : { level: 'warn', message: `Saat ini "${val}", spesifikasi menetapkan Asia/Makassar (WITA).` },
});

check('Aplikasi & Domain', 'SESSION_COOKIE_NAME', {
  required: true,
});

// 3. Keamanan Login (Cloudflare Turnstile)
check('Cloudflare Turnstile', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY', {
  required: isProd,
  hint: 'Wajib di produksi agar widget Turnstile tampil di halaman /masuk.',
});

check('Cloudflare Turnstile', 'TURNSTILE_SECRET_KEY', {
  required: isProd,
  hint: 'Wajib di produksi; login server otomatis menolak jika kosong saat NODE_ENV=production.',
});

// 4. Penyimpanan Berkas
const storageDriver = getEnv('STORAGE_DRIVER') || (isProd ? 'r2' : 'local');
check('Penyimpanan Berkas', 'STORAGE_DRIVER', {
  required: true,
  validate: (val) => {
    if (val !== 'r2' && val !== 'local') return 'Harus bernilai "r2" atau "local".';
    if (isProd && val !== 'r2') {
      return 'Di produksi wajib memakai STORAGE_DRIVER=r2 (bukan local).';
    }
    return true;
  },
});

if (storageDriver === 'r2' || isProd) {
  check('Penyimpanan Berkas (R2)', 'R2_ACCOUNT_ID', {
    required: isProd || storageDriver === 'r2',
    hint: 'ID akun Cloudflare R2.',
  });
  check('Penyimpanan Berkas (R2)', 'R2_ACCESS_KEY_ID', {
    required: isProd || storageDriver === 'r2',
    hint: 'Access key R2 (izin baca/tulis bucket publik & privat).',
  });
  check('Penyimpanan Berkas (R2)', 'R2_SECRET_ACCESS_KEY', {
    required: isProd || storageDriver === 'r2',
    hint: 'Secret access key R2.',
  });
  check('Penyimpanan Berkas (R2)', 'R2_BUCKET', {
    required: isProd || storageDriver === 'r2',
    hint: 'Nama bucket publik (untuk poster peluang).',
  });
  check('Penyimpanan Berkas (R2)', 'R2_BUCKET_PRIVATE', {
    required: isProd || storageDriver === 'r2',
    hint: 'Nama bucket privat (untuk bukti lomba, sertifikat, dokumentasi).',
  });
  check('Penyimpanan Berkas (R2)', 'R2_PUBLIC_BASE_URL', {
    required: isProd || storageDriver === 'r2',
    hint: 'URL publik CDN/R2 untuk poster peluang (diawali https://).',
    validate: (val) => (!val.startsWith('https://') ? 'Harus diawali https://.' : true),
  });
}

// 5. Email Notifikasi & Cron
check('Email & Cron', 'SMTP_HOST', { required: isProd });
check('Email & Cron', 'SMTP_PORT', {
  required: isProd,
  validate: (val) => {
    const port = Number.parseInt(val, 10);
    return Number.isInteger(port) && port > 0 && port <= 65535
      ? true
      : 'Harus berupa nomor port valid (mis. 587 atau 465).';
  },
});
check('Email & Cron', 'SMTP_USER', {
  required: isProd,
  hint: 'Alamat email Gmail organisasi pengirim notifikasi.',
  validate: (val) => (!val.includes('@') ? 'Harus berupa alamat email valid.' : true),
});
check('Email & Cron', 'SMTP_PASS', {
  required: isProd,
  hint: 'Gmail App Password (16 karakter).',
});
check('Email & Cron', 'MAIL_FROM_NAME', { required: isProd });
check('Email & Cron', 'MAIL_REPLY_TO', {
  required: false,
  hint: 'Opsional: alamat balasan email pengurus (mis. kompres@...).',
  validate: (val) => (!val.includes('@') ? 'Harus berupa alamat email valid.' : true),
});
check('Email & Cron', 'MAIL_DAILY_CAP', {
  required: isProd,
  validate: (val) => {
    const cap = Number.parseInt(val, 10);
    if (!Number.isInteger(cap) || cap <= 0) return 'Harus bilangan bulat positif (rekomendasi: 400).';
    if (cap > 480) {
      return {
        level: 'warn',
        message: 'Di atas 480/hari berisiko menyentuh batas harian Gmail SMTP (500/hari).',
      };
    }
    return true;
  },
});
check('Email & Cron', 'CRON_SECRET', {
  required: isProd,
  hint: 'Token acak minimal 24 karakter untuk autentikasi /api/cron/notifikasi.',
  validate: (val) =>
    val.length < 24 ? `Minimal 24 karakter (saat ini ${val.length} karakter).` : true,
});

// Output ringkasan rapi tanpa membocorkan nilai rahasia
console.log(`\n=== Pemeriksaan Lingkungan Portal Kompres (mode: ${mode}) ===\n`);
console.log(`Lolos      : ${passed.length} variabel`);
console.log(`Peringatan : ${warnings.length}`);
console.log(`Wajib diisi: ${issues.length}\n`);

if (warnings.length > 0) {
  console.log('PERINGATAN:');
  for (const w of warnings) {
    console.log(`  [!] [${w.group}] ${w.key}: ${w.message}`);
  }
  console.log('');
}

if (issues.length > 0) {
  console.log('BELUM SIAP (WAJIB DILENGKAPI):');
  for (const item of issues) {
    console.log(`  [X] [${item.group}] ${item.key}: ${item.message}`);
  }
  console.log('\nStatus: GAGAL — lengkapi variabel di atas sebelum menjalankan di mode ini.\n');
  process.exit(1);
}

console.log('Status: SIAP — semua variabel wajib sudah terisi dengan format valid.\n');
process.exit(0);
