# Brief Integrasi Poin Lomba & Sanksi Treatment — Tim Pengembang Portal PSDM

Dokumen ini berisi daftar lengkap dan presisi perubahan yang diperlukan di repo **Portal PSDM** agar total poin, leaderboard, riwayat, dan ambang SP pada Portal PSDM **100% sinkron** dengan Portal Kompres (satu database Turso bersama).

---

## 1. Gambaran Umum

Saat ini Portal PSDM menghitung total poin periode aktif dari 2 sumber:
1. `T_Absensi.poin_didapat` (JOIN `T_Kegiatan` WHERE `id_periode = periode_aktif`)
2. `T_Catatan_PDH.poin_didapat` (JOIN `T_Sesi_PDH` WHERE `id_periode = periode_aktif AND is_skipped = 0`)

Di Portal Kompres (Fase 1 & Fase 2), kini ada **2 tabel tambahan** pada database yang sama yang memengaruhi poin periode aktif:
3. **`T_Poin_Lomba`** (penambahan poin positif):
   - `id_perisai`, `id_periode`, `id_partisipasi`, `id_tahap`, `id_capaian`
   - `jenis_poin` (`'capaian'` | `'bonus_ketua_tim'` | `'penetapan_psdm'`)
   - `poin_didapat` (INTEGER positif, mis. `+10`, `+15`, `+25`, `+50`, `+75`)
   - `keterangan` (TEXT), `created_at` (epoch detik)
4. **`T_Monev_Rapor`** (sanksi otomatis Treatment H+14):
   - `id_perisai`, `id_periode`, `id_sesi`
   - `hasil` (`'dalam_treatment'` | `'lulus_treatment'` | `'gagal_treatment'`)
   - `poin_sanksi` (INTEGER `0` atau `-25` bila gagal Treatment H+14)
   - `sanksi_diterapkan_pada` (epoch detik)

> **Status sisi Portal Kompres & catatan kompatibilitas (pembaruan 2026-12-26):**
> - **Sudah diimplementasi di sisi Kompres:** Migrasi tabel `T_Poin_Lomba` (Fase 1) dan `T_Monev_Rapor` (Fase 2), perhitungan total poin terpadu (`apps/kompres/src/features/poin/queries.ts`), halaman penetapan poin khusus PSDM (`/psdm/penetapan-poin`), serta evaluasi otomatis Treatment H+14 (`-25` poin pada `T_Monev_Rapor.poin_sanksi`) melalui Cloudflare Cron Trigger (`*/5 * * * *`, handler `scheduled()` di `apps/kompres/src/worker.ts` → `POST /api/cron/notifikasi`).
> - **Belum diimplementasi di sisi Kompres (Fase 3):** Bantuan administrasi, bimtek, papan peringkat publik (`/peringkat`), rekap lintas periode (`/kompres/rekap`).
> - Role Portal Kompres memakai `M_Role.modul = 'kompres'`, sehingga filter `M_Role WHERE modul = 'psdm'` di Portal PSDM tidak terpengaruh sama sekali. Selama `T_Poin_Lomba` dan `T_Monev_Rapor` kosong, dampaknya **nol**.
> - Portal Kompres kini berjalan di **Cloudflare Workers** (`vinext` + `@prisma/adapter-libsql/web`, domain `kompres.perisaiumi.web.id`) dengan penyimpanan **Backblaze B2** dan email **Resend**. Perubahan infrastruktur ini **tidak memerlukan perubahan stack/storage/email apa pun di Portal PSDM**; Portal PSDM juga tetap kompatibel dengan `M_Akun.password_hash` (Kompres mendukung verifikasi `bcrypt` dan PBKDF2 legacy 100.000 iterasi tanpa rehash).
> - Portal PSDM cukup membaca `T_Poin_Lomba` dan `T_Monev_Rapor` di query `getPointsSummary` tanpa perlu membuat cron tambahan.

---

## 2. Langkah 0 (Wajib): Satukan Perhitungan Total Poin di Satu Fungsi Server

Buat satu helper terpusat di server PSDM, misalnya `getPointsSummary(idPeriode, idPerisai?)`, lalu gunakan fungsi tersebut di seluruh endpoint agar tidak ada selisih antar halaman.

Contoh query CTE baku (sama persis dengan yang digunakan Portal Kompres di `apps/kompres/src/features/poin/queries.ts`):

```sql
WITH abs AS (
  SELECT a.id_perisai, COALESCE(SUM(a.poin_didapat), 0) AS pts
  FROM T_Absensi a
  JOIN T_Kegiatan k ON k.id_kegiatan = a.id_kegiatan
  WHERE k.id_periode = :idPeriode
  GROUP BY a.id_perisai
),
pdh AS (
  SELECT c.id_perisai, COALESCE(SUM(c.poin_didapat), 0) AS pts
  FROM T_Catatan_PDH c
  JOIN T_Sesi_PDH s ON s.id_sesi_pdh = c.id_sesi_pdh
  WHERE s.id_periode = :idPeriode AND s.is_skipped = 0
  GROUP BY c.id_perisai
),
lomba AS (
  SELECT p.id_perisai, COALESCE(SUM(p.poin_didapat), 0) AS pts
  FROM T_Poin_Lomba p
  WHERE p.id_periode = :idPeriode
  GROUP BY p.id_perisai
),
sanksi AS (
  SELECT r.id_perisai, COALESCE(SUM(r.poin_sanksi), 0) AS pts
  FROM T_Monev_Rapor r
  WHERE r.id_periode = :idPeriode AND r.poin_sanksi < 0
  GROUP BY r.id_perisai
)
SELECT
  m.id_perisai,
  COALESCE(abs.pts, 0)    AS kegiatan_points,
  COALESCE(pdh.pts, 0)    AS pdh_points,
  COALESCE(lomba.pts, 0)  AS lomba_points,
  COALESCE(sanksi.pts, 0) AS sanksi_points,
  (COALESCE(abs.pts, 0) + COALESCE(pdh.pts, 0) + COALESCE(lomba.pts, 0) + COALESCE(sanksi.pts, 0)) AS delta_points
FROM M_Anggota m
LEFT JOIN abs    ON abs.id_perisai = m.id_perisai
LEFT JOIN pdh    ON pdh.id_perisai = m.id_perisai
LEFT JOIN lomba  ON lomba.id_perisai = m.id_perisai
LEFT JOIN sanksi ON sanksi.id_perisai = m.id_perisai
WHERE m.status = 'aktif' AND m.deleted_at IS NULL;
```

> **Poin dasar 100 & ambang SP (50, 30, 15):** Tetap dihitung di Portal PSDM seperti biasa (`100 + delta_points` jika Portal PSDM memakai basis 100). Yang perlu disamakan adalah komponen penjumlahan `delta_points` (`kegiatan + pdh + lomba + sanksi`).

---

## 3. Daftar 4 Titik Kode yang Wajib Diperbarui di Portal PSDM

Disarankan membungkus integrasi ini di balik feature flag env (mis. `ENABLE_KOMPRES_POINTS=true`) agar rilis aman dan mudah diuji:

1. **`GET /api/points/leaderboard` (`src/server/routes/points.ts`)**
   - Tambahkan agregasi `SUM(poin_didapat)` dari `T_Poin_Lomba` + `SUM(poin_sanksi)` dari `T_Monev_Rapor` (`WHERE poin_sanksi < 0`) ke `totalPoints`.
   - Opsional: kembalikan field breakdown `lombaPoints` dan `sanksiMonevPoints` agar UI PSDM bisa menampilkan rincian sumber.

2. **`GET /api/points/history/:userId`**
   - Gabungkan baris `T_Poin_Lomba` (JOIN `T_Partisipasi_Tahap` untuk kolom `tahap`) ke `mergedHistory` dengan `source: 'LOMBA'`.
   - Gabungkan pula baris `T_Monev_Rapor` (`WHERE poin_sanksi < 0`) dengan `source: 'LOMBA'` (atau `'MONEV'`), keterangan `Sanksi Treatment H+14 (<judul_sesi>)`, nilai `-25`, dan timestamp `COALESCE(sanksi_diterapkan_pada, updated_at)`.
   - Tampilkan `keterangan`, `jenis_poin` (`capaian` / `bonus_ketua_tim` / `penetapan_psdm`), dan `tahap` pada detail baris.

3. **`GET /api/points/log` + `PointsLogPanel.tsx`**
   - Tampilkan mutasi dari `T_Poin_Lomba` dan sanksi `T_Monev_Rapor` di buku besar poin.
   - Tambahkan opsi filter sumber **`Lomba`** di `PointsLogPanel.tsx`.

4. **`DashboardView.tsx` + `/api/sync/live`**
   - Pastikan kartu **"Total Poin Anda"** ikut menjumlahkan poin lomba dan sanksi Treatment (karena kartu ini sebelumnya menghitung sendiri di sisi client — sebaiknya ambil langsung dari hasil fungsi server `getPointsSummary`).

---

## 4. Checklist Verifikasi Konsistensi (Definition of Done)

- [ ] Dengan `ENABLE_KOMPRES_POINTS=false`, semua angka PSDM tidak berubah.
- [ ] Dengan `ENABLE_KOMPRES_POINTS=true`, pilih 3 pengurus uji (1 dengan poin lomba saja, 1 dengan poin lomba + bonus ketua tim, 1 dengan sanksi `-25` Treatment H+14):
  - Total poin delta di Leaderboard PSDM **sama persis** dengan halaman `/poin` di Portal Kompres.
  - Kartu "Total Poin Anda" di `DashboardView.tsx` sama persis dengan angka di Leaderboard PSDM.
  - Riwayat `/api/points/history/:userId` dan `PointsLogPanel` menampilkan baris lomba (`+poin`) dan sanksi Treatment (`-25`).
- [ ] Hanya 4 titik di atas yang perlu diperbarui di Portal PSDM; tidak perlu migrasi database tambahan karena seluruh tabel sudah diterapkan dari Portal Kompres.
