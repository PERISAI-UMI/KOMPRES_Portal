import { getDb, Prisma } from '@perisai/db';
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

export async function listAllCategories(): Promise<CategoryListItem[]> {
  const db = getDb();
  const rows = await db.m_Kategori_Lomba.findMany({
    orderBy: [{ urutan: 'asc' }, { nama_kategori: 'asc' }],
    include: {
      _count: {
        select: {
          T_Kompetisi: true,
          T_Partisipasi_Lomba: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id_kategori: row.id_kategori,
    nama_kategori: row.nama_kategori,
    urutan: row.urutan,
    is_utama: row.is_utama,
    is_active: row.is_active,
    updated_at: row.updated_at,
    usageCount: row._count.T_Kompetisi + row._count.T_Partisipasi_Lomba,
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
    const conditions: Prisma.Sql[] = [Prisma.sql`c.status = 'published'`];

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        Prisma.sql`(c.nama_kompetisi LIKE ${pattern} OR c.penyelenggara LIKE ${pattern} OR c.kategori LIKE ${pattern})`,
      );
    }

    if (idKategori) {
      conditions.push(Prisma.sql`c.id_kategori = ${idKategori}`);
    }

    if (tingkat) {
      conditions.push(Prisma.sql`c.tingkat = ${tingkat}`);
    }

    if (statusBuka === 'buka') {
      conditions.push(
        Prisma.sql`(c.deadline_pendaftaran IS NULL OR c.deadline_pendaftaran >= ${nowEpoch})`,
      );
    } else if (statusBuka === 'tutup') {
      conditions.push(Prisma.sql`c.deadline_pendaftaran < ${nowEpoch}`);
    }

    const whereClause = Prisma.join(conditions, ' AND ');

    const rows = await db.$queryRaw<(RawOppListRow & { total_count: number | bigint })[]>`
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
    `;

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
  const row = await db.t_Kompetisi.findFirst({
    where: { slug, status: 'published' },
    include: {
      M_Kategori_Lomba: { select: { id_kategori: true, nama_kategori: true } },
      _count: { select: { T_Partisipasi_Lomba: true } },
    },
  });

  if (!row) return null;

  return {
    ...row,
    kategoriLabel: row.M_Kategori_Lomba?.nama_kategori ?? row.kategori,
    participationCount: row._count.T_Partisipasi_Lomba,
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

  const andClauses: Prisma.T_KompetisiWhereInput[] = [];

  if (params.search?.trim()) {
    const q = params.search.trim();
    andClauses.push({
      OR: [
        { nama_kompetisi: { contains: q } },
        { penyelenggara: { contains: q } },
        { slug: { contains: q } },
      ],
    });
  }

  if (params.status && params.status !== 'semua') {
    andClauses.push({ status: params.status });
  }

  if (params.perluDilengkapi) {
    andClauses.push({ id_kategori: null });
  }

  const where: Prisma.T_KompetisiWhereInput = andClauses.length > 0 ? { AND: andClauses } : {};

  const [total, rows] = await Promise.all([
    db.t_Kompetisi.count({ where }),
    db.t_Kompetisi.findMany({
      where,
      orderBy: [{ updated_at: 'desc' }, { id_kompetisi: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        M_Kategori_Lomba: { select: { nama_kategori: true } },
        _count: { select: { T_Partisipasi_Lomba: true } },
      },
    }),
  ]);

  const items: OpportunitySummaryItem[] = rows.map((row) => ({
    id_kompetisi: row.id_kompetisi,
    slug: row.slug,
    nama_kompetisi: row.nama_kompetisi,
    penyelenggara: row.penyelenggara,
    tipe: row.tipe,
    tingkat: row.tingkat,
    kategori: row.M_Kategori_Lomba?.nama_kategori ?? row.kategori,
    id_kategori: row.id_kategori,
    jenis_peserta: row.jenis_peserta,
    deadline_pendaftaran: row.deadline_pendaftaran,
    tanggal_pelaksanaan: row.tanggal_pelaksanaan,
    status: row.status,
    updated_at: row.updated_at,
    link_pendaftaran: row.link_pendaftaran,
    link_panduan: row.link_panduan,
    link_poster: row.link_poster,
    participationCount: row._count.T_Partisipasi_Lomba,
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
  const row = await db.t_Kompetisi.findUnique({
    where: { id_kompetisi: idKompetisi },
    include: {
      M_Kategori_Lomba: { select: { id_kategori: true, nama_kategori: true } },
      _count: { select: { T_Partisipasi_Lomba: true } },
    },
  });
  if (!row) return null;

  return {
    ...row,
    kategoriLabel: row.M_Kategori_Lomba?.nama_kategori ?? row.kategori,
    participationCount: row._count.T_Partisipasi_Lomba,
  };
}
