import { getDb, type Prisma } from '@perisai/db';
import { AUDIT_SOURCE } from '@/lib/audit-source';
import type { SessionUser } from '@/lib/auth/session';

export type AuditAction =
  | 'CREATE_PARTICIPATION'
  | 'ADD_STAGE'
  | 'RESUBMIT_STAGE'
  | 'VERIFY_STAGE'
  | 'REJECT_STAGE'
  | 'SAVE_COMPETITION_CATEGORY'
  | 'CREATE_OPPORTUNITY'
  | 'UPDATE_OPPORTUNITY'
  | 'DELETE_OPPORTUNITY'
  | 'SAVE_INTEREST'
  | 'SAVE_POINT_CATALOG'
  | 'SET_CUSTOM_POINTS'
  | 'SEND_NOTIFICATION';

export type AuditEntity =
  | 'partisipasi'
  | 'tahap'
  | 'aturan_poin'
  | 'kategori_lomba'
  | 'kompetisi'
  | 'peminatan';

type DbLike = ReturnType<typeof getDb> | Prisma.TransactionClient;

export async function writeAuditLog(params: {
  db?: DbLike;
  session: SessionUser;
  aksi: AuditAction;
  entitas: AuditEntity;
  idEntitas: string | number;
  dataLama?: Record<string, unknown> | null;
  dataBaru: Record<string, unknown>;
}): Promise<void> {
  const client = params.db ?? getDb();
  const primaryRole = params.session.isKompresAdmin
    ? 'KOMPRES_ADMIN'
    : (params.session.roles[0] ?? 'KOMPRES_PENGURUS');

  const payloadBaru = {
    ...params.dataBaru,
    _source: AUDIT_SOURCE,
    _actor: {
      prn: params.session.idPerisai,
      name: params.session.namaLengkap,
      role: primaryRole,
    },
  };

  await client.t_Audit_Log.create({
    data: {
      id_akun: params.session.idAkun,
      aksi: params.aksi,
      entitas: params.entitas,
      id_entitas: String(params.idEntitas),
      data_lama: params.dataLama ? JSON.stringify(params.dataLama) : null,
      data_baru: JSON.stringify(payloadBaru),
    },
  });
}
