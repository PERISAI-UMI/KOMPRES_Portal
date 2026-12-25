import { T_Notifikasi, type DbOrTx } from '@perisai/db';

export type NotificationOutboxInput = typeof T_Notifikasi.$inferInsert;

/**
 * Menulis outbox sekaligus dan mengabaikan duplikat berdasarkan unique key DB.
 * ON CONFLICT DO NOTHING membuat deduplikasi tetap aman saat dua request masuk bersamaan.
 */
export async function insertNotificationsIgnoreDuplicates(
  tx: DbOrTx,
  rows: NotificationOutboxInput[],
): Promise<void> {
  if (rows.length === 0) return;

  const nowEpoch = Math.floor(Date.now() / 1000);
  await tx
    .insert(T_Notifikasi)
    .values(
      rows.map((row) => ({
        id_perisai: row.id_perisai ?? null,
        email_tujuan: row.email_tujuan ?? null,
        kanal: row.kanal,
        jenis: row.jenis,
        judul: row.judul,
        isi: row.isi,
        tautan: row.tautan ?? null,
        prioritas: row.prioritas ?? 5,
        status: row.status ?? 'antre',
        percobaan: row.percobaan ?? 0,
        pesan_error: row.pesan_error ?? null,
        jadwal_kirim: row.jadwal_kirim ?? nowEpoch,
        dikirim_pada: row.dikirim_pada ?? null,
        dibaca_pada: row.dibaca_pada ?? null,
        dedup_key: row.dedup_key ?? null,
        dibuat_oleh: row.dibuat_oleh ?? null,
        created_at: row.created_at ?? nowEpoch,
      })),
    )
    .onConflictDoNothing();
}
