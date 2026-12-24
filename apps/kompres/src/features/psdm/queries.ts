import { getDb } from '@perisai/db';
import type { ParticipationStage } from '@/features/partisipasi/schema';

export interface PendingCustomPointStage {
  id_tahap: number;
  id_partisipasi: number;
  judul_kompetisi: string;
  tingkat: string;
  kategoriLabel: string;
  tahap: ParticipationStage;
  tanggal: string;
  label_peringkat: string | null;
  departemenNama: string;
  pelaporNama: string;
  diverifikasiPada: number | null;
  capaianNama: string;
  members: Array<{
    id_perisai: string | null;
    nama_anggota: string;
    peran: string;
  }>;
}

export interface RecentPsdmPointDecision {
  id_poin: number;
  id_tahap: number;
  id_partisipasi: number;
  judul_kompetisi: string;
  nama_penerima: string;
  id_perisai: string;
  poin_didapat: number;
  keterangan: string;
  created_at: number;
}

interface RawPendingStageRow {
  id_tahap: number | bigint;
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  tingkat: string;
  kategori_label: string;
  tahap: string;
  tanggal: string;
  label_peringkat: string | null;
  departemen_nama: string | null;
  pelapor_nama: string | null;
  diverifikasi_pada: number | bigint | null;
  capaian_nama: string | null;
}

interface RawMemberRow {
  id_partisipasi: number | bigint;
  id_perisai: string | null;
  nama_anggota: string;
  peran: string;
}

interface RawRecentDecisionRow {
  id_poin: number | bigint;
  id_tahap: number | bigint;
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  nama_lengkap: string;
  id_perisai: string;
  poin_didapat: number | bigint;
  keterangan: string;
  created_at: number | bigint;
}

export async function getPsdmCustomPointsData(): Promise<{
  pending: PendingCustomPointStage[];
  recentDecisions: RecentPsdmPointDecision[];
}> {
  const db = getDb();

  const [pendingRows, memberRows, recentRows] = await Promise.all([
    db.$queryRaw<RawPendingStageRow[]>`
      SELECT
        t.id_tahap,
        p.id_partisipasi,
        p.judul_kompetisi,
        p.tingkat,
        COALESCE(k.nama_kategori, p.kategori_lain, 'Lainnya') AS kategori_label,
        t.tahap,
        t.tanggal,
        t.label_peringkat,
        d.nama_departemen AS departemen_nama,
        m.nama_lengkap AS pelapor_nama,
        t.diverifikasi_pada,
        c.nama AS capaian_nama
      FROM T_Partisipasi_Tahap t
      JOIN T_Partisipasi_Lomba p ON p.id_partisipasi = t.id_partisipasi
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = p.id_kategori
      LEFT JOIN M_Departemen d ON d.id_departemen = p.id_departemen
      LEFT JOIN M_Anggota m ON m.id_perisai = p.id_pelapor
      LEFT JOIN M_Capaian_Lomba c ON c.id_capaian = t.id_capaian
      WHERE t.status_verifikasi = 'terverifikasi'
        AND t.status_poin = 'menunggu_penetapan'
      ORDER BY t.diverifikasi_pada ASC, t.id_tahap ASC
      LIMIT 100
    `,
    db.$queryRaw<RawMemberRow[]>`
      SELECT pa.id_partisipasi, pa.id_perisai, pa.nama_anggota, pa.peran
      FROM T_Partisipasi_Anggota pa
      WHERE pa.id_partisipasi IN (
        SELECT DISTINCT id_partisipasi
        FROM T_Partisipasi_Tahap
        WHERE status_verifikasi = 'terverifikasi'
          AND status_poin = 'menunggu_penetapan'
      )
      ORDER BY pa.peran DESC, pa.id_partisipasi_anggota ASC
    `,
    db.$queryRaw<RawRecentDecisionRow[]>`
      SELECT
        pl.id_poin,
        pl.id_tahap,
        pl.id_partisipasi,
        p.judul_kompetisi,
        m.nama_lengkap,
        pl.id_perisai,
        pl.poin_didapat,
        pl.keterangan,
        pl.created_at
      FROM T_Poin_Lomba pl
      JOIN T_Partisipasi_Lomba p ON p.id_partisipasi = pl.id_partisipasi
      JOIN M_Anggota m ON m.id_perisai = pl.id_perisai
      WHERE pl.jenis_poin = 'penetapan_psdm'
      ORDER BY pl.created_at DESC, pl.id_poin DESC
      LIMIT 20
    `,
  ]);

  const membersByPart = new Map<number, PendingCustomPointStage['members']>();
  for (const row of memberRows) {
    const pid = Number(row.id_partisipasi);
    const list = membersByPart.get(pid) ?? [];
    list.push({
      id_perisai: row.id_perisai,
      nama_anggota: row.nama_anggota,
      peran: row.peran,
    });
    membersByPart.set(pid, list);
  }

  const pending: PendingCustomPointStage[] = pendingRows.map((r) => {
    const pid = Number(r.id_partisipasi);
    return {
      id_tahap: Number(r.id_tahap),
      id_partisipasi: pid,
      judul_kompetisi: r.judul_kompetisi,
      tingkat: r.tingkat,
      kategoriLabel: r.kategori_label,
      tahap: r.tahap as ParticipationStage,
      tanggal: r.tanggal,
      label_peringkat: r.label_peringkat,
      departemenNama: r.departemen_nama ?? 'Pengurus Inti',
      pelaporNama: r.pelapor_nama ?? 'Pengurus',
      diverifikasiPada: r.diverifikasi_pada !== null ? Number(r.diverifikasi_pada) : null,
      capaianNama: r.capaian_nama ?? 'Capaian lain, poin ditetapkan PSDM',
      members: membersByPart.get(pid) ?? [],
    };
  });

  const recentDecisions: RecentPsdmPointDecision[] = recentRows.map((r) => ({
    id_poin: Number(r.id_poin),
    id_tahap: Number(r.id_tahap),
    id_partisipasi: Number(r.id_partisipasi),
    judul_kompetisi: r.judul_kompetisi,
    nama_penerima: r.nama_lengkap,
    id_perisai: r.id_perisai,
    poin_didapat: Number(r.poin_didapat),
    keterangan: r.keterangan,
    created_at: Number(r.created_at),
  }));

  return { pending, recentDecisions };
}
