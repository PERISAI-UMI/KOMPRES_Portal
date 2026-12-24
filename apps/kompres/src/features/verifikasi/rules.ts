import { BONUS_KETUA_TIM_POIN } from '@/features/capaian/schema';
import type { ParticipationStage, WinnerCode } from '@/features/partisipasi/schema';

export interface VerifierCheckInput {
  verifierPrn: string;
  idPelapor: string | null;
  memberPrns: Array<string | null>;
}

/**
 * Aturan auth_rbac.rules: verifikator tidak boleh memverifikasi laporan yang melibatkan dirinya
 * (sebagai pelapor atau anggota tim).
 */
export function isVerifierInvolved(input: VerifierCheckInput): boolean {
  if (input.idPelapor && input.idPelapor === input.verifierPrn) return true;
  return input.memberPrns.some((prn) => prn !== null && prn === input.verifierPrn);
}

/**
 * Saran kode capaian berdasarkan tahap, tingkat, peringkat, dan status bidang utama.
 * Keputusan akhir tetap berada di tangan verifikator.
 */
export function suggestCapaianCode(params: {
  tahap: ParticipationStage;
  tingkat: string;
  kodePeringkat: WinnerCode | string | null;
  isKategoriUtama: boolean;
}): string {
  if (params.tahap === 'submit') {
    if (params.tingkat === 'Nasional' || params.tingkat === 'Internasional') {
      return 'SUBMIT_NASIONAL';
    }
    return 'TANPA_POIN';
  }

  if (params.tahap === 'finalis') {
    if (params.tingkat === 'Internasional') {
      return 'DELEGASI';
    }
    return 'LOLOS_PENDANAAN';
  }

  // tahap === 'pemenang'
  // TODO(open_decision:juara_harapan): juara harapan / penghargaan khusus diarahkan ke LAINNYA_PSDM
  if (
    params.kodePeringkat === 'juara_harapan' ||
    params.kodePeringkat === 'penghargaan_khusus'
  ) {
    return 'LAINNYA_PSDM';
  }

  if (!params.isKategoriUtama) {
    return 'LUAR_BIDANG_UTAMA';
  }

  switch (params.tingkat) {
    case 'Internasional':
      return 'INTL_JUARA';
    case 'Nasional':
      return 'JUARA_NASIONAL';
    case 'Regional':
      return 'JUARA_REGIONAL';
    default:
      return 'JUARA_UNIVERSITAS';
  }
}

export interface PointsMember {
  id_perisai: string | null;
  nama_anggota: string;
  peran: string;
}

export interface PlannedPointEntry {
  id_perisai: string;
  nama_anggota: string;
  jenis_poin: 'capaian' | 'bonus_ketua_tim';
  poin_didapat: number;
  keterangan: string;
}

export interface StagePointsPlan {
  status_poin: 'diberikan' | 'menunggu_penetapan' | 'tidak_ada';
  entries: PlannedPointEntry[];
  totalPoinDibagikan: number;
}

/**
 * Menghitung rencana poin untuk satu tahap saat disetujui:
 * - Keputusan poin_tim (2026-12-14): setiap anggota tim ber-PRN mendapat poin PENUH; non-PERISAI tidak.
 * - TODO(open_decision:poin_berjenjang): default menumpuk per tahap terverifikasi.
 * - TODO(open_decision:bonus_ketua_tim_kapan): bonus Ketua Tim (+10) sekali per lomba tim pada tahap pertama terverifikasi.
 * - Capaian dengan poin NULL (LAINNYA_PSDM) -> status_poin='menunggu_penetapan', tanpa baris poin capaian.
 * - Capaian dengan poin 0 (TANPA_POIN) -> status_poin='tidak_ada', tanpa baris poin capaian.
 */
export function computeStagePointsPlan(params: {
  capaian: {
    id_capaian: number;
    kode: string;
    nama: string;
    poin: number | null;
  };
  jenisPeserta: 'individu' | 'tim' | string;
  judulKompetisi: string;
  members: readonly PointsMember[];
  alreadyHasTeamLeaderBonus: boolean;
}): StagePointsPlan {
  const entries: PlannedPointEntry[] = [];
  let status_poin: StagePointsPlan['status_poin'];

  if (params.capaian.poin === null) {
    status_poin = 'menunggu_penetapan';
  } else if (params.capaian.poin <= 0) {
    status_poin = 'tidak_ada';
  } else {
    status_poin = 'diberikan';
    const seen = new Set<string>();
    for (const member of params.members) {
      if (!member.id_perisai || seen.has(member.id_perisai)) continue;
      seen.add(member.id_perisai);
      entries.push({
        id_perisai: member.id_perisai,
        nama_anggota: member.nama_anggota,
        jenis_poin: 'capaian',
        poin_didapat: params.capaian.poin,
        keterangan: `${params.capaian.nama} — ${params.judulKompetisi}`,
      });
    }
  }

  // Bonus Ketua Tim +10: hanya lomba tim, hanya peran 'Ketua Tim' ber-PRN, sekali per lomba
  if (params.jenisPeserta === 'tim' && !params.alreadyHasTeamLeaderBonus) {
    const leader = params.members.find(
      (m) => m.peran === 'Ketua Tim' && m.id_perisai !== null,
    );
    if (leader && leader.id_perisai) {
      entries.push({
        id_perisai: leader.id_perisai,
        nama_anggota: leader.nama_anggota,
        jenis_poin: 'bonus_ketua_tim',
        poin_didapat: BONUS_KETUA_TIM_POIN,
        keterangan: `Bonus Ketua Tim — ${params.judulKompetisi}`,
      });
    }
  }

  const totalPoinDibagikan = entries.reduce((sum, e) => sum + e.poin_didapat, 0);
  return { status_poin, entries, totalPoinDibagikan };
}

const STAGE_PRIORITY: Record<ParticipationStage, number> = {
  submit: 1,
  finalis: 2,
  pemenang: 3,
};

/** Menghitung tahap_tertinggi hanya dari tahap yang berstatus 'terverifikasi'. */
export function computeHighestVerifiedStage(
  stages: ReadonlyArray<{ tahap: string; status_verifikasi: string }>,
): ParticipationStage | null {
  let best: ParticipationStage | null = null;
  let bestRank = 0;

  for (const s of stages) {
    if (s.status_verifikasi !== 'terverifikasi') continue;
    const key = s.tahap as ParticipationStage;
    const rank = STAGE_PRIORITY[key] ?? 0;
    if (rank > bestRank) {
      best = key;
      bestRank = rank;
    }
  }

  return best;
}

export interface PrestasiDraftPayload {
  id_perisai: string;
  nama_kompetisi: string;
  judul_karya: string | null;
  kategori: string | null;
  tingkat: string;
  peringkat: string;
  tahun: number;
  penyelenggara: string | null;
  foto_dokumentasi: string | null;
  link_sertifikat: string | null;
  id_partisipasi: number;
  anggota: Array<{
    id_perisai: string | null;
    nama_anggota: string;
    peran: string;
  }>;
}

/**
 * Pemetaan otomatis ke T_Prestasi + T_Prestasi_Anggota saat tahap pemenang terverifikasi
 * (business_rules.prestasi_auto_create).
 */
export function buildPrestasiPayload(params: {
  id_partisipasi: number;
  judul_kompetisi: string;
  judul_karya: string | null;
  kategori: string | null;
  tingkat: string;
  penyelenggara: string | null;
  label_peringkat: string | null;
  tanggal: string;
  members: readonly PointsMember[];
  berkas: ReadonlyArray<{ jenis_berkas: string; url: string }>;
}): PrestasiDraftPayload | null {
  const leaderWithPrn = params.members.find(
    (m) => m.peran === 'Ketua Tim' && m.id_perisai !== null,
  );
  const firstWithPrn = params.members.find((m) => m.id_perisai !== null);
  const owner = leaderWithPrn ?? firstWithPrn;

  if (!owner || !owner.id_perisai) {
    return null;
  }

  const yearMatch = /^(\d{4})-/.exec(params.tanggal.trim());
  const tahun = yearMatch ? Number.parseInt(yearMatch[1] ?? '', 10) : new Date().getUTCFullYear();

  const firstDoc = params.berkas.find((b) => b.jenis_berkas === 'dokumentasi');
  const firstCert = params.berkas.find((b) => b.jenis_berkas === 'sertifikat');

  return {
    id_perisai: owner.id_perisai,
    nama_kompetisi: params.judul_kompetisi,
    judul_karya: params.judul_karya,
    kategori: params.kategori,
    tingkat: params.tingkat,
    peringkat: params.label_peringkat ?? 'Pemenang',
    tahun,
    penyelenggara: params.penyelenggara,
    foto_dokumentasi: firstDoc?.url ?? null,
    link_sertifikat: firstCert?.url ?? null,
    id_partisipasi: params.id_partisipasi,
    anggota: params.members.map((m) => ({
      id_perisai: m.id_perisai,
      nama_anggota: m.nama_anggota,
      peran: m.peran,
    })),
  };
}
