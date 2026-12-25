import {
  and,
  count,
  desc,
  eq,
  getDb,
  isNull,
  like,
  M_Kategori_Lomba,
  or,
  sql,
  T_Kompetisi,
  T_Partisipasi_Lomba,
} from '@perisai/db';
import { cachedQuery } from '@/lib/cache';
import { listActiveCategoriesCached } from '@/lib/master-cache';

export interface CategoryListItem {
  id_kategori: number;
  nama_kategori: string;
  urutan: number;
  is_utama: number;
  is_active: number;
  updated_at: number;
  usageCount: number;
}

interface RawCategoryListRow {
  id_kategori: number | bigint;
  nama_kategori: string;
  urutan: number | bigint;
  is_utama: number | bigint;
  is_active: number | bigint;
  updated_at: number | bigint;
  usage_count: number | bigint;
}

export async function listAllCategories(): Promise<CategoryListItem[]> {
  const db = getDb();
  const rows = await db.all<RawCategoryListRow>(sql`
    SELECT
      k.id_kategori,
      k.nama_kategori,
      k.urutan,
      k.is_utama,
      k.is_active,
      k.updated_at,
      (SELECT COUNT(*) FROM T_Kompetisi c WHERE c.id_kategori = k.id_kategori)
      + (SELECT COUNT(*) FROM T_Partisipasi_Lomba p WHERE p.id_kategori = k.id_kategori) AS usage_count
    FROM M_Kategori_Lomba k
    ORDER BY k.urutan ASC, k.nama_kategori ASC
  `);

  return rows.map((row) => ({
    id_kategori: Number(row.id_kategori),
    nama_kategori: row.nama_kategori,
    urutan: Number(row.urutan),
    is_utama: Number(row.is_utama),
    is_active: Number(row.is_active),
    updated_at: Number(row.updated_at),
    usageCount: Number(row.usage_count),
  }));
}

export async function listActiveCategories() {
  return listActiveCategoriesCached();
}

export interface OpportunitySummaryItem {
  id_kompetisi: number;
  slug: string;
  nama_kompetisi: string;
  penyelenggara: string;
  tipe: string;
  tingkat: string;
  kategori: string;
  id_kategori: number | null;
  jenis_peserta: string | null;
  deadline_pendaftaran: number | null;
  tanggal_pelaksanaan: string | null;
  status: string;
  updated_at: number;
  link_pendaftaran: string | null;
  link_panduan: string | null;
  link_poster: string | null;
  participationCount: number;
}

export interface PaginatedOpportunities {
  items: OpportunitySummaryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  asOfEpoch: number;
}

const DEFAULT_PAGE_SIZE = 10;
const PUBLISHED_OPPORTUNITIES_CACHE_TTL_MS = 10_000;

interface RawOppListRow {
  id_kompetisi: number | bigint;
  slug: string;
  nama_kompetisi: string;
  penyelenggara: string;
  tipe: string;
  tingkat: string;
  kategori_label: string;
  id_kategori: number | bigint | null;
  jenis_peserta: string | null;
  deadline_pendaftaran: number | bigint | null;
  tanggal_pelaksanaan: string | null;
  status: string;
  updated_at: number | bigint;
  link_pendaftaran: string | null;
  link_panduan: string | null;
  link_poster: string | null;
  participation_count: number | bigint;
}

export async function listPublishedOpportunities(params: {
  search?: string;
  idKategori?: number;
  tingkat?: string;
  statusBuka?: 'buka' | 'tutup' | 'semua';
  page?: number;
  pageSize?: number;
}): Promise<PaginatedOpportunities> {
  const pageSize = Math.min(Math.max(1, params.pageSize ?? DEFAULT_PAGE_SIZE), DEFAULT_PAGE_SIZE);
  const page = Math.max(1, params.page ?? 1);
  const offset = (page - 1) * pageSize;
  const search = params.search?.trim() ?? '';
  const idKategori = params.idKategori ?? null;
  const tingkat = params.tingkat?.trim() ?? '';
  const statusBuka = params.statusBuka ?? 'buka';
  const cacheKey = `opportunities:published:${JSON.stringify({ search, idKategori, tingkat, statusBuka, page, pageSize })}`;

  return cachedQuery(cacheKey, PUBLISHED_OPPORTUNITIES_CACHE_TTL_MS, async () => {
    const db = getDb();
    const nowEpoch = Math.floor(Date.now() / 1000);
    const conditions = [sql`c.status = 'published'`];

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        sql`(c.nama_kompetisi LIKE ${pattern} OR c.penyelenggara LIKE ${pattern} OR c.kategori LIKE ${pattern})`,
      );
    }

    if (idKategori) {
      conditions.push(sql`c.id_kategori = ${idKategori}`);
    }

    if (tingkat) {
      conditions.push(sql`c.tingkat = ${tingkat}`);
    }

    if (statusBuka === 'buka') {
      conditions.push(sql`(c.deadline_pendaftaran IS NULL OR c.deadline_pendaftaran >= ${nowEpoch})`);
    } else if (statusBuka === 'tutup') {
      conditions.push(sql`c.deadline_pendaftaran < ${nowEpoch}`);
    }

    const whereClause = sql.join(conditions, sql` AND `);

    const rows = await db.all<RawOppListRow & { total_count: number | bigint }>(sql`
      SELECT
        c.id_kompetisi,
        c.slug,
        c.nama_kompetisi,
        c.penyelenggara,
        c.tipe,
        c.tingkat,
        COALESCE(k.nama_kategori, c.kategori) AS kategori_label,
        c.id_kategori,
        c.jenis_peserta,
        c.deadline_pendaftaran,
        c.tanggal_pelaksanaan,
        c.status,
        c.updated_at,
        c.link_pendaftaran,
        c.link_panduan,
        c.link_poster,
        (SELECT COUNT(*) FROM T_Partisipasi_Lomba p WHERE p.id_kompetisi = c.id_kompetisi) AS participation_count,
        COUNT(*) OVER () AS total_count
      FROM T_Kompetisi c
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = c.id_kategori
      WHERE ${whereClause}
      ORDER BY c.deadline_pendaftaran ASC, c.created_at DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `);

    const total = Number(rows[0]?.total_count ?? 0);
    const items: OpportunitySummaryItem[] = rows.map((row) => ({
      id_kompetisi: Number(row.id_kompetisi),
      slug: row.slug,
      nama_kompetisi: row.nama_kompetisi,
      penyelenggara: row.penyelenggara,
      tipe: row.tipe,
      tingkat: row.tingkat,
      kategori: row.kategori_label,
      id_kategori: row.id_kategori !== null ? Number(row.id_kategori) : null,
      jenis_peserta: row.jenis_peserta,
      deadline_pendaftaran:
        row.deadline_pendaftaran !== null ? Number(row.deadline_pendaftaran) : null,
      tanggal_pelaksanaan: row.tanggal_pelaksanaan,
      status: row.status,
      updated_at: Number(row.updated_at),
      link_pendaftaran: row.link_pendaftaran,
      link_panduan: row.link_panduan,
      link_poster: row.link_poster,
      participationCount: Number(row.participation_count),
    }));

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      asOfEpoch: nowEpoch,
    };
  });
}

export async function getPublishedOpportunityBySlug(slug: string) {
  const db = getDb();
  const [row] = await db
    .select({
      kompetisi: T_Kompetisi,
      kat_id: M_Kategori_Lomba.id_kategori,
      kat_nama: M_Kategori_Lomba.nama_kategori,
    })
    .from(T_Kompetisi)
    .leftJoin(M_Kategori_Lomba, eq(M_Kategori_Lomba.id_kategori, T_Kompetisi.id_kategori))
    .where(and(eq(T_Kompetisi.slug, slug), eq(T_Kompetisi.status, 'published')))
    .limit(1);

  if (!row) return null;

  const [countRow] = await db
    .select({ total: count() })
    .from(T_Partisipasi_Lomba)
    .where(eq(T_Partisipasi_Lomba.id_kompetisi, row.kompetisi.id_kompetisi));

  return {
    ...row.kompetisi,
    M_Kategori_Lomba:
      row.kat_id !== null && row.kat_nama !== null
        ? { id_kategori: row.kat_id, nama_kategori: row.kat_nama }
        : null,
    kategoriLabel: row.kat_nama ?? row.kompetisi.kategori,
    participationCount: countRow?.total ?? 0,
  };
}

export async function listAdminOpportunities(params: {
  search?: string;
  status?: string;
  perluDilengkapi?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedOpportunities> {
  const db = getDb();
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const page = Math.max(1, params.page ?? 1);
  const nowEpoch = Math.floor(Date.now() / 1000);

  const whereClauses = [];

  if (params.search?.trim()) {
    const pattern = `%${params.search.trim()}%`;
    whereClauses.push(
      or(
        like(T_Kompetisi.nama_kompetisi, pattern),
        like(T_Kompetisi.penyelenggara, pattern),
        like(T_Kompetisi.slug, pattern),
      ),
    );
  }

  if (params.status && params.status !== 'semua') {
    whereClauses.push(eq(T_Kompetisi.status, params.status));
  }

  if (params.perluDilengkapi) {
    whereClauses.push(isNull(T_Kompetisi.id_kategori));
  }

  const where = whereClauses.length > 0 ? and(...whereClauses) : undefined;

  const [totalRows, rows] = await Promise.all([
    db.select({ total: count() }).from(T_Kompetisi).where(where),
    db
      .select({
        id_kompetisi: T_Kompetisi.id_kompetisi,
        slug: T_Kompetisi.slug,
        nama_kompetisi: T_Kompetisi.nama_kompetisi,
        penyelenggara: T_Kompetisi.penyelenggara,
        tipe: T_Kompetisi.tipe,
        tingkat: T_Kompetisi.tingkat,
        kategori: T_Kompetisi.kategori,
        kat_nama: M_Kategori_Lomba.nama_kategori,
        id_kategori: T_Kompetisi.id_kategori,
        jenis_peserta: T_Kompetisi.jenis_peserta,
        deadline_pendaftaran: T_Kompetisi.deadline_pendaftaran,
        tanggal_pelaksanaan: T_Kompetisi.tanggal_pelaksanaan,
        status: T_Kompetisi.status,
        updated_at: T_Kompetisi.updated_at,
        link_pendaftaran: T_Kompetisi.link_pendaftaran,
        link_panduan: T_Kompetisi.link_panduan,
        link_poster: T_Kompetisi.link_poster,
        participation_count: sql<number>`(SELECT COUNT(*) FROM T_Partisipasi_Lomba p WHERE p.id_kompetisi = ${T_Kompetisi.id_kompetisi})`,
      })
      .from(T_Kompetisi)
      .leftJoin(M_Kategori_Lomba, eq(M_Kategori_Lomba.id_kategori, T_Kompetisi.id_kategori))
      .where(where)
      .orderBy(desc(T_Kompetisi.updated_at), desc(T_Kompetisi.id_kompetisi))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  const total = totalRows[0]?.total ?? 0;
  const items: OpportunitySummaryItem[] = rows.map((row) => ({
    id_kompetisi: row.id_kompetisi,
    slug: row.slug,
    nama_kompetisi: row.nama_kompetisi,
    penyelenggara: row.penyelenggara,
    tipe: row.tipe,
    tingkat: row.tingkat,
    kategori: row.kat_nama ?? row.kategori,
    id_kategori: row.id_kategori,
    jenis_peserta: row.jenis_peserta,
    deadline_pendaftaran: row.deadline_pendaftaran,
    tanggal_pelaksanaan: row.tanggal_pelaksanaan,
    status: row.status,
    updated_at: row.updated_at,
    link_pendaftaran: row.link_pendaftaran,
    link_panduan: row.link_panduan,
    link_poster: row.link_poster,
    participationCount: Number(row.participation_count ?? 0),
  }));

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    asOfEpoch: nowEpoch,
  };
}

export async function getOpportunityById(idKompetisi: number) {
  const db = getDb();
  const [row] = await db
    .select({
      kompetisi: T_Kompetisi,
      kat_id: M_Kategori_Lomba.id_kategori,
      kat_nama: M_Kategori_Lomba.nama_kategori,
    })
    .from(T_Kompetisi)
    .leftJoin(M_Kategori_Lomba, eq(M_Kategori_Lomba.id_kategori, T_Kompetisi.id_kategori))
    .where(eq(T_Kompetisi.id_kompetisi, idKompetisi))
    .limit(1);
  if (!row) return null;

  const [countRow] = await db
    .select({ total: count() })
    .from(T_Partisipasi_Lomba)
    .where(eq(T_Partisipasi_Lomba.id_kompetisi, row.kompetisi.id_kompetisi));

  return {
    ...row.kompetisi,
    M_Kategori_Lomba:
      row.kat_id !== null && row.kat_nama !== null
        ? { id_kategori: row.kat_id, nama_kategori: row.kat_nama }
        : null,
    kategoriLabel: row.kat_nama ?? row.kompetisi.kategori,
    participationCount: countRow?.total ?? 0,
  };
}
