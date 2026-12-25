import { Prisma, type Prisma as PrismaTypes } from '@perisai/db';

/**
 * Menulis outbox sekaligus dan mengabaikan duplikat berdasarkan unique key DB.
 * INSERT OR IGNORE membuat deduplikasi tetap aman saat dua request masuk bersamaan.
 */
export async function insertNotificationsIgnoreDuplicates(
  tx: PrismaTypes.TransactionClient,
  rows: PrismaTypes.T_NotifikasiCreateManyInput[],
): Promise<void> {
  if (rows.length === 0) return;

  const values = rows.map(
    (row) =>
      Prisma.sql`(
      ${row.id_perisai ?? null},
      ${row.email_tujuan ?? null},
      ${row.kanal},
      ${row.jenis},
      ${row.judul},
      ${row.isi},
      ${row.tautan ?? null},
      ${row.prioritas ?? 5},
      ${row.status ?? 'antre'},
      ${row.percobaan ?? 0},
      ${row.pesan_error ?? null},
      ${row.jadwal_kirim ?? Math.floor(Date.now() / 1000)},
      ${row.dikirim_pada ?? null},
      ${row.dibaca_pada ?? null},
      ${row.dedup_key ?? null},
      ${row.dibuat_oleh ?? null},
      ${row.created_at ?? Math.floor(Date.now() / 1000)}
    )`,
  );

  await tx.$executeRaw(Prisma.sql`
    INSERT OR IGNORE INTO T_Notifikasi (
      id_perisai,
      email_tujuan,
      kanal,
      jenis,
      judul,
      isi,
      tautan,
      prioritas,
      status,
      percobaan,
      pesan_error,
      jadwal_kirim,
      dikirim_pada,
      dibaca_pada,
      dedup_key,
      dibuat_oleh,
      created_at
    ) VALUES ${Prisma.join(values)}
  `);
}
