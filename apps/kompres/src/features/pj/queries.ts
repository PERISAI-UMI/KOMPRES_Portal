import { getDb, sql } from '@perisai/db';
import {
  getActivePeriodCached,
  listActiveDepartmentsCached,
  listActiveMembersCached,
} from '@/lib/master-cache';

interface RawPjRow {
  id_pj: number | bigint;
  id_perisai: string;
  nama_pj: string;
  id_departemen: number | bigint | null;
  nama_departemen: string | null;
  singkatan: string | null;
  trisula: string | null;
  catatan: string | null;
  created_at: number | bigint;
  lomba_departemen: number | bigint;
}

export async function getPjDepartemenData() {
  const [periode, departments, members] = await Promise.all([
    getActivePeriodCached(),
    listActiveDepartmentsCached(),
    listActiveMembersCached(),
  ]);

  if (!periode) {
    return {
      periodeNama: null,
      assignments: [],
      departments,
      members,
    };
  }

  const db = getDb();
  const rows = await db.all<RawPjRow>(sql`
    SELECT
      pj.id_pj,
      pj.id_perisai,
      m.nama_lengkap AS nama_pj,
      pj.id_departemen,
      d.nama_departemen,
      d.singkatan,
      pj.trisula,
      pj.catatan,
      pj.created_at,
      CASE
        WHEN pj.id_departemen IS NOT NULL THEN (
          SELECT COUNT(DISTINCT p.id_partisipasi)
          FROM T_Partisipasi_Lomba p
          WHERE p.id_periode = pj.id_periode
            AND p.id_departemen = pj.id_departemen
            AND p.status_partisipasi <> 'mundur'
        )
        ELSE 0
      END AS lomba_departemen
    FROM T_PJ_Kompres pj
    JOIN M_Anggota m ON m.id_perisai = pj.id_perisai
    LEFT JOIN M_Departemen d ON d.id_departemen = pj.id_departemen
    WHERE pj.id_periode = ${periode.id_periode}
    ORDER BY
      CASE WHEN pj.id_departemen IS NULL THEN 1 ELSE 0 END ASC,
      COALESCE(d.nama_departemen, pj.trisula) ASC,
      m.nama_lengkap ASC
  `);

  return {
    periodeNama: periode.nama_periode,
    assignments: rows.map((r) => ({
      id_pj: Number(r.id_pj),
      id_perisai: r.id_perisai,
      nama_pj: r.nama_pj,
      id_departemen: r.id_departemen !== null ? Number(r.id_departemen) : null,
      nama_departemen: r.nama_departemen,
      singkatan: r.singkatan,
      trisula: r.trisula,
      catatan: r.catatan ?? '',
      created_at: Number(r.created_at),
      lomba_departemen: Number(r.lomba_departemen),
    })),
    departments,
    members,
  };
}
