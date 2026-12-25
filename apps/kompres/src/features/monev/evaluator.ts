import { and, eq, getDb, sql, T_Monev_Rapor } from '@perisai/db';
import { invalidateCacheByPrefix } from '@/lib/cache';
import { evaluateTreatmentOutcome } from './schema';

interface ActiveRaporRow {
  id_rapor: number | bigint;
  id_sesi: number | bigint;
  id_periode: number | bigint;
  id_perisai: string;
  jumlah_lomba_awal: number | bigint;
  dimulai_pada: number | bigint;
  tenggat_treatment: number | bigint;
  jumlah_lomba_terakhir: number | bigint;
  lomba_baru_sejak_treatment: number | bigint;
}

const SYNC_COOLDOWN_MS = 30_000;
let lastSyncAtMs = 0;
let inflightSync: Promise<{ checked: number; passed: number; sanctioned: number }> | null = null;

function isWorkersRuntime(): boolean {
  if (Symbol.for('__cloudflare-context__') in globalThis) return true;
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  return nav?.userAgent === 'Cloudflare-Workers';
}

/**
 * Mengevaluasi semua Rapor Merah berstatus `dalam_treatment`:
 * - Jika pengurus sudah melaporkan lomba baru sejak Treatment dimulai -> `lulus_treatment` (0 sanksi).
 * - Jika sudah melewati H+14 tanpa pembaruan lomba baru -> otomatis `gagal_treatment` + sanksi `-25` poin.
 *
 * Aman dipanggil berkali-kali (idempoten) dan memiliki cooldown 30 detik kecuali `force: true`.
 */
export async function syncActiveTreatments(options?: {
  force?: boolean;
  idPerisai?: string;
}): Promise<{ checked: number; passed: number; sanctioned: number }> {
  const force = options?.force ?? false;
  const targetPrn = options?.idPerisai;
  const nowMs = Date.now();

  if (!force && !targetPrn && nowMs - lastSyncAtMs < SYNC_COOLDOWN_MS) {
    return { checked: 0, passed: 0, sanctioned: 0 };
  }

  if (!targetPrn && inflightSync) {
    return inflightSync;
  }

  const run = async () => {
    const db = getDb();
    const nowEpoch = Math.floor(Date.now() / 1000);

    const rows = targetPrn
      ? await db.all<ActiveRaporRow>(sql`
          SELECT
            r.id_rapor,
            r.id_sesi,
            r.id_periode,
            r.id_perisai,
            r.jumlah_lomba_awal,
            r.dimulai_pada,
            r.tenggat_treatment,
            (
              SELECT COUNT(DISTINCT p.id_partisipasi)
              FROM T_Partisipasi_Lomba p
              WHERE p.id_periode = r.id_periode
                AND p.status_partisipasi <> 'mundur'
                AND (
                  p.id_pelapor = r.id_perisai
                  OR EXISTS (
                    SELECT 1 FROM T_Partisipasi_Anggota pa
                    WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = r.id_perisai
                  )
                )
            ) AS jumlah_lomba_terakhir,
            (
              SELECT COUNT(DISTINCT p.id_partisipasi)
              FROM T_Partisipasi_Lomba p
              WHERE p.id_periode = r.id_periode
                AND p.status_partisipasi <> 'mundur'
                AND p.created_at > r.dimulai_pada
                AND (
                  p.id_pelapor = r.id_perisai
                  OR EXISTS (
                    SELECT 1 FROM T_Partisipasi_Anggota pa
                    WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = r.id_perisai
                  )
                )
            ) AS lomba_baru_sejak_treatment
          FROM T_Monev_Rapor r
          WHERE r.hasil = 'dalam_treatment' AND r.id_perisai = ${targetPrn}
        `)
      : await db.all<ActiveRaporRow>(sql`
          SELECT
            r.id_rapor,
            r.id_sesi,
            r.id_periode,
            r.id_perisai,
            r.jumlah_lomba_awal,
            r.dimulai_pada,
            r.tenggat_treatment,
            (
              SELECT COUNT(DISTINCT p.id_partisipasi)
              FROM T_Partisipasi_Lomba p
              WHERE p.id_periode = r.id_periode
                AND p.status_partisipasi <> 'mundur'
                AND (
                  p.id_pelapor = r.id_perisai
                  OR EXISTS (
                    SELECT 1 FROM T_Partisipasi_Anggota pa
                    WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = r.id_perisai
                  )
                )
            ) AS jumlah_lomba_terakhir,
            (
              SELECT COUNT(DISTINCT p.id_partisipasi)
              FROM T_Partisipasi_Lomba p
              WHERE p.id_periode = r.id_periode
                AND p.status_partisipasi <> 'mundur'
                AND p.created_at > r.dimulai_pada
                AND (
                  p.id_pelapor = r.id_perisai
                  OR EXISTS (
                    SELECT 1 FROM T_Partisipasi_Anggota pa
                    WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = r.id_perisai
                  )
                )
            ) AS lomba_baru_sejak_treatment
          FROM T_Monev_Rapor r
          WHERE r.hasil = 'dalam_treatment'
        `);

    let passed = 0;
    let sanctioned = 0;

    for (const row of rows) {
      const idRapor = Number(row.id_rapor);
      const jumlahAwal = Number(row.jumlah_lomba_awal);
      const jumlahTerakhir = Number(row.jumlah_lomba_terakhir);
      const lombaBaru = Number(row.lomba_baru_sejak_treatment);
      const tenggat = Number(row.tenggat_treatment);

      const outcome = evaluateTreatmentOutcome({
        jumlahLombaAwal: jumlahAwal,
        jumlahLombaTerakhir: jumlahTerakhir,
        lombaBaruSelamaTreatment: lombaBaru,
        tenggatEpoch: tenggat,
        nowEpoch,
      });

      if (outcome.hasil === 'lulus_treatment') {
        const updated = await db
          .update(T_Monev_Rapor)
          .set({
            hasil: 'lulus_treatment',
            jumlah_lomba_terakhir: jumlahTerakhir,
            poin_sanksi: 0,
            diselesaikan_pada: nowEpoch,
            updated_at: nowEpoch,
          })
          .where(and(eq(T_Monev_Rapor.id_rapor, idRapor), eq(T_Monev_Rapor.hasil, 'dalam_treatment')))
          .returning({ id_rapor: T_Monev_Rapor.id_rapor });
        if (updated.length === 1) passed++;
      } else if (outcome.hasil === 'gagal_treatment') {
        const updated = await db
          .update(T_Monev_Rapor)
          .set({
            hasil: 'gagal_treatment',
            jumlah_lomba_terakhir: jumlahTerakhir,
            poin_sanksi: outcome.poinSanksi,
            sanksi_diterapkan_pada: nowEpoch,
            diselesaikan_pada: nowEpoch,
            updated_at: nowEpoch,
          })
          .where(and(eq(T_Monev_Rapor.id_rapor, idRapor), eq(T_Monev_Rapor.hasil, 'dalam_treatment')))
          .returning({ id_rapor: T_Monev_Rapor.id_rapor });
        if (updated.length === 1) sanctioned++;
      } else if (jumlahTerakhir !== jumlahAwal) {
        await db
          .update(T_Monev_Rapor)
          .set({ jumlah_lomba_terakhir: jumlahTerakhir, updated_at: nowEpoch })
          .where(eq(T_Monev_Rapor.id_rapor, idRapor));
      }
    }

    if (sanctioned > 0 || passed > 0) {
      invalidateCacheByPrefix('points:');
    }

    if (!targetPrn) {
      lastSyncAtMs = Date.now();
    }

    return { checked: rows.length, passed, sanctioned };
  };

  if (targetPrn || isWorkersRuntime()) {
    return run();
  }

  inflightSync = run().finally(() => {
    inflightSync = null;
  });

  return inflightSync;
}
