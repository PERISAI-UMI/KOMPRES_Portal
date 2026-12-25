# Brief Penyesuaian Dua Pintu & Revalidate — Tim Pengembang Web Sistem Informasi (CMS)

Dokumen ini merangkum pembaruan yang disarankan di repo **Web Sistem Informasi (CMS + Publik)** agar input peluang lomba dua pintu (`T_Kompetisi`), perlindungan database (`db/guard.mjs`), dan pembaruan cache berjalan mulus bersama Portal Kompres.

> **Prinsip keamanan & status sisi Portal Kompres (pembaruan 2026-12-26):**
> - Portal Kompres sudah dibuat agar **tidak merusak** Web Sistem Informasi versi saat ini (kolom baru `T_Kompetisi.id_kategori` dan `T_Kompetisi.jenis_peserta` bersifat `NULLABLE`, dan Portal Kompres tetap mengisi kolom teks lama `T_Kompetisi.kategori`).
> - **Sudah diimplementasi di sisi Kompres:** 19 tabel baru Kompres (9 Fase 1 + 10 Fase 2) dan kolom aditif `T_Kompetisi`/`T_Prestasi`, input peluang dua pintu dengan optimistic locking (`updated_at`), penulisan otomatis `T_Prestasi` saat tahap pemenang terverifikasi, endpoint `POST https://kompres.perisaiumi.web.id/api/revalidate`, serta pemanggil otomatis `notifyCmsRevalidate()` (`apps/kompres/src/features/kompetisi/revalidate.ts`).
> - Pembaruan di bawah menyempurnakan sinkronisasi dua arah di sisi Web Sistem Informasi.

---

## 1. Perbarui `db/guard.mjs` (Wajib untuk Keamanan Migrasi Bersama)

Daftar 9 tabel terlindungi PSDM lama di `db/guard.mjs` sudah usang. Perbarui daftar tabel terlindungi agar mencakup seluruh **34 tabel lama + 19 tabel baru Portal Kompres (total 53 tabel `M_`/`T_`)**:

- **Tabel Kompres Fase 1 (9):** `M_Kategori_Lomba`, `M_Capaian_Lomba`, `T_Peminatan_Lomba`, `T_Partisipasi_Lomba`, `T_Partisipasi_Anggota`, `T_Partisipasi_Tahap`, `T_Partisipasi_Berkas`, `T_Poin_Lomba`, `T_Notifikasi`.
- **Tabel Kompres Fase 2 (10):** `T_Monev_Sesi`, `T_Monev_Respons`, `T_Monev_Tim`, `T_Monev_Catatan_Tim`, `T_Monev_Rapor`, `T_PJ_Kompres`, `M_Mentor`, `T_Pendampingan`, `T_Sesi_Pendampingan`, `T_Tugas_Pendampingan`.

---

## 2. Penyesuaian Form Peluang (`T_Kompetisi`) — 8 Butir

Agar peluang yang diinput dari CMS maupun dari Portal Kompres memiliki kualitas data yang seragam:

1. **Dropdown Kategori (`id_kategori`):** Ambil pilihan dari `M_Kategori_Lomba WHERE is_active = 1 ORDER BY urutan`. Boleh opsional (`NULL` = ditandai "perlu dilengkapi" di Portal Kompres). Jika dipilih, isi `id_kategori` sekaligus salin `nama_kategori` ke kolom teks lama `kategori`.
2. **Dropdown Jenis Peserta (`jenis_peserta`):** Pilihan opsional: `Belum ditentukan (NULL)`, `individu`, `tim`, `keduanya`.
3. **Dropdown Tingkat (`tingkat`):** Gunakan 4 nilai baku SOP: `Universitas`, `Regional`, `Nasional`, `Internasional` (jangan lagi memakai istilah `Internal`).
4. **Pemetaan Kolom `tipe`:** Di sisi Portal Kompres (`apps/kompres/src/features/kompetisi/schema.ts`), form saat ini menulis 3 nilai baku (`lomba`, `beasiswa`, `seminar`) dan mendukung pembacaan label `hibah`. Pastikan nilai yang ditulis CMS ke `T_Kompetisi.tipe` selaras, dan informasikan ke tim Kompres jika CMS memetakan opsi `MAGANG` ke nilai tertentu.
5. **Kolom Audit Penulis & Editor:** Saat create/update `T_Kompetisi`, isi `penulis_id` (saat create) dan `diperbarui_oleh` (saat create & update) dengan `id_perisai` pengguna yang login.
6. **Sumber di `T_Audit_Log`:** Sertakan `"_source": "sistem-informasi"` pada JSON `T_Audit_Log.data_baru` agar audit dapat membedakan perubahan dari CMS vs Portal Kompres (`"_source": "kompres"`).
7. **Pencegahan Konflik Edit Bersamaan (Optimistic Locking):** Kirim nilai `updated_at` awal saat form edit dibuka; sebelum `UPDATE`, bandingkan dengan `updated_at` terbaru di database. Jika berbeda, tolak dengan pesan agar pengguna memuat ulang halaman.
8. **Pesan Galat Hapus Media di Galeri (`T_Media`):** Karena `T_Partisipasi_Berkas.id_media` memakai `ON DELETE RESTRICT`, penghapusan media di Galeri CMS akan gagal bila berkas dipakai sebagai bukti lomba. Tangkap error foreign key tersebut dan tampilkan pesan ramah: *"Media tidak dapat dihapus karena sedang dipakai sebagai bukti laporan lomba."*

---

## 3. Sinkronisasi Cache Dua Arah (Endpoint Revalidate)

### A. Memanggil Portal Kompres dari CMS (Sudah Aktif di Portal Kompres!)
Setiap kali CMS menyimpan/menghapus peluang di `T_Kompetisi`, CMS dapat memanggil endpoint Portal Kompres agar daftar `/peluang` di Kompres langsung terbarui tanpa menunggu TTL cache:

- **URL:** `POST https://kompres.perisaiumi.web.id/api/revalidate`
- **Header:** `Authorization: Bearer <REVALIDATE_SECRET>` (atau `x-revalidate-secret: <REVALIDATE_SECRET>`)
- **Body JSON:**
  ```json
  {
    "scope": "peluang",
    "slug": "nama-slug-lomba-opsional"
  }
  ```
- **Respons sukses (200):**
  ```json
  {
    "ok": true,
    "revalidated": ["/", "/peluang", "/kompres/peluang", "/lapor/baru", "/peluang/..."]
  }
  ```

### B. Endpoint Revalidate di Sisi Web Sistem Informasi (Opsional)
Portal Kompres sudah menyiapkan pemanggil otomatis (`apps/kompres/src/features/kompetisi/revalidate.ts`) setiap kali Kompres menyimpan atau menghapus peluang. Jika tim CMS menyediakan endpoint serupa (mis. `POST https://<DOMAIN_CMS>/api/revalidate` yang memanggil `revalidatePublicPaths()` dan menerima header `Authorization: Bearer <CMS_REVALIDATE_SECRET>`), cukup berikan URL + token tersebut untuk dimasukkan ke secret Wrangler / `.env` Portal Kompres:
- `CMS_REVALIDATE_URL=https://<DOMAIN_CMS>/api/revalidate`
- `CMS_REVALIDATE_SECRET=<token-rahasia>`

---

## 4. Perubahan Infrastruktur Portal Kompres (Backblaze B2 & Cloudflare Workers) — Dampak ke Web Sistem Informasi

Per 2026-12-26, Portal Kompres berjalan di **Cloudflare Workers (`vinext`, domain `kompres.perisaiumi.web.id`)** dan menyimpan berkas unggahannya di **Backblaze B2** (`STORAGE_DRIVER=b2`, bucket publik & privat terpisah dari R2 milik Web Sistem Informasi). Ada **2 penyesuaian kecil** di sisi Web Sistem Informasi agar tampilan poster & prestasi tetap mulus:

1. **Whitelist domain gambar di `next.config` (`images.remotePatterns`) & header `Content-Security-Policy` (`img-src`):**
   - Poster peluang (`T_Kompetisi.link_poster`) yang diunggah dari Portal Kompres dapat memakai URL publik Backblaze B2 (`https://*.backblazeb2.com` / nilai `B2_PUBLIC_BASE_URL`) atau endpoint Portal Kompres (`https://kompres.perisaiumi.web.id/api/berkas/...`).
   - Pastikan kedua domain tersebut diizinkan pada `images.remotePatterns` dan CSP `img-src` di Web Sistem Informasi agar poster peluang dari Kompres tidak terblokir saat dirender di `/peluang`.
2. **Penanganan baris `T_Media` milik Kompres di Galeri CMS:**
   - Karena `T_Media` dipakai bersama di database tetapi file unggahan Portal Kompres berada di bucket Backblaze B2 (dengan pola `kunci_penyimpanan` berawalan `publik/peluang/` atau `privat/kompres/`), Galeri CMS sebaiknya **tidak mencoba menghapus objek R2** untuk baris `T_Media` dengan prefix tersebut (atau menyaringnya dari daftar hapus massal Galeri CMS), di samping menangkap error `ON DELETE RESTRICT` pada bukti lomba.

---

## 5. Ringkasan Scope

Hanya 4 bagian di atas (`db/guard.mjs`, 8 butir form peluang + pesan hapus media, endpoint revalidate opsional, dan whitelist domain gambar B2/Kompres) yang perlu diperbarui di Web Sistem Informasi. Tidak ada perubahan tabel wajib dari sisi CMS.
