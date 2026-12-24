# Brief Penyesuaian Dua Pintu & Revalidate — Tim Pengembang Web Sistem Informasi (CMS)

Dokumen ini merangkum pembaruan yang disarankan di repo **Web Sistem Informasi (CMS + Publik)** agar input peluang lomba dua pintu (`T_Kompetisi`), perlindungan database (`db/guard.mjs`), dan pembaruan cache berjalan mulus bersama Portal Kompres.

> **Prinsip keamanan:** Portal Kompres sudah dibuat agar **tidak merusak** Web Sistem Informasi versi saat ini (kolom baru `T_Kompetisi.id_kategori` dan `T_Kompetisi.jenis_peserta` bersifat `NULLABLE`, dan Portal Kompres tetap mengisi kolom teks lama `T_Kompetisi.kategori`). Pembaruan di bawah menyempurnakan sinkronisasi dua arah.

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
4. **Pemetaan Kolom `tipe`:** Pastikan nilai yang ditulis ke `T_Kompetisi.tipe` selaras dengan nilai yang dibaca Portal Kompres (`lomba`, `beasiswa`, `seminar`, `hibah`). Informasikan ke tim Kompres jika CMS memetakan opsi `MAGANG` ke nilai tertentu.
5. **Kolom Audit Penulis & Editor:** Saat create/update `T_Kompetisi`, isi `penulis_id` (saat create) dan `diperbarui_oleh` (saat create & update) dengan `id_perisai` pengguna yang login.
6. **Sumber di `T_Audit_Log`:** Sertakan `"_source": "sistem-informasi"` pada JSON `T_Audit_Log.data_baru` agar audit dapat membedakan perubahan dari CMS vs Portal Kompres (`"_source": "kompres"`).
7. **Pencegahan Konflik Edit Bersamaan (Optimistic Locking):** Kirim nilai `updated_at` awal saat form edit dibuka; sebelum `UPDATE`, bandingkan dengan `updated_at` terbaru di database. Jika berbeda, tolak dengan pesan agar pengguna memuat ulang halaman.
8. **Pesan Galat Hapus Media di Galeri (`T_Media`):** Karena `T_Partisipasi_Berkas.id_media` memakai `ON DELETE RESTRICT`, penghapusan media di Galeri CMS akan gagal bila berkas dipakai sebagai bukti lomba. Tangkap error foreign key tersebut dan tampilkan pesan ramah: *"Media tidak dapat dihapus karena sedang dipakai sebagai bukti laporan lomba."*

---

## 3. Sinkronisasi Cache Dua Arah (Endpoint Revalidate)

### A. Memanggil Portal Kompres dari CMS (Sudah Aktif di Portal Kompres!)
Setiap kali CMS menyimpan/menghapus peluang di `T_Kompetisi`, CMS dapat memanggil endpoint Portal Kompres agar daftar `/peluang` di Kompres langsung terbarui tanpa menunggu TTL cache:

- **URL:** `POST https://<DOMAIN_KOMPRES>/api/revalidate`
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

## 4. Ringkasan Scope

Hanya 3 bagian di atas (`db/guard.mjs`, 8 butir form peluang + pesan hapus media, dan endpoint revalidate opsional) yang perlu diperbarui di Web Sistem Informasi. Tidak ada perubahan tabel wajib dari sisi CMS.
