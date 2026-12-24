import { notFound } from 'next/navigation';
import { hasPermission } from '@perisai/permissions';
import { IconAlertTriangle, IconExternalLink, IconFile } from '@/components/icons';
import {
  PageHeader,
  PodiumStepper,
  StatusBadge,
  formatFileSize,
  type VerificationStatus,
} from '@/components/ui';
import {
  AddStageButton,
  ResubmitStageButton,
} from '@/features/partisipasi/components/stage-action-sheet';
import { getParticipationDetailForUser } from '@/features/partisipasi/queries';
import {
  EVIDENCE_FILE_LABELS,
  PARTICIPATION_STAGES,
  STAGE_SHORT_LABELS,
  type EvidenceFileKind,
  type ParticipationStage,
} from '@/features/partisipasi/schema';
import { requirePermission } from '@/lib/auth/session';
import { formatIsoDateId, getTodayWitaIso } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Detail lomba saya' };

export default async function DetailLombaSayaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission('kompres:self:read');
  const { id } = await params;
  const idNum = Number.parseInt(id, 10);
  if (!Number.isInteger(idNum) || idNum <= 0) notFound();

  const detail = await getParticipationDetailForUser(idNum, session);
  if (!detail) notFound();

  const reportedStages = new Set(detail.stages.map((s) => s.tahap as ParticipationStage));
  const missingStages = PARTICIPATION_STAGES.filter((s) => !reportedStages.has(s));
  const canEdit = detail.isMember && hasPermission(session.permissions, 'kompres:self:write');
  const todayWita = getTodayWitaIso();

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title={detail.judul_kompetisi}
        description={detail.penyelenggara ?? undefined}
        backHref="/lomba-saya"
        backLabel="Lomba saya"
        action={
          canEdit && missingStages.length > 0 ? (
            <AddStageButton
              idPartisipasi={detail.id_partisipasi}
              hasKompetisi={Boolean(detail.id_kompetisi)}
              missingStages={missingStages}
              todayWita={todayWita}
            />
          ) : undefined
        }
      />

      {/* Signature PodiumStepper */}
      <section
        aria-label="Perkembangan tahap lomba"
        className="rounded-surface border border-border bg-surface-1 p-5"
      >
        <PodiumStepper
          stages={detail.stages.map((s) => ({
            tahap: s.tahap as ParticipationStage,
            status_verifikasi: s.status_verifikasi as VerificationStatus,
            label_peringkat: s.label_peringkat,
          }))}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Daftar tahap & berkas */}
        <div className="space-y-4 lg:col-span-2">
          <h2 className="font-display text-lg font-bold text-text">Tahap yang dilaporkan</h2>

          {detail.stages.map((stage) => {
            const stageKey = stage.tahap as ParticipationStage;
            const status = stage.status_verifikasi as VerificationStatus;
            const myPoints = stage.T_Poin_Lomba.filter(
              (p) => p.id_perisai === session.idPerisai,
            );

            return (
              <article
                key={stage.id_tahap}
                className="space-y-4 rounded-surface border border-border bg-surface-1 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold text-text">
                      {STAGE_SHORT_LABELS[stageKey]}
                      {stage.label_peringkat ? ` — ${stage.label_peringkat}` : ''}
                    </h3>
                    <p className="text-xs text-muted">
                      Tanggal: {formatIsoDateId(stage.tanggal)}
                    </p>
                  </div>
                  <StatusBadge status={status} />
                </div>

                {/* Catatan penolakan */}
                {status === 'ditolak' && stage.catatan_verifikasi ? (
                  <div
                    role="alert"
                    className="space-y-3 rounded-control border border-danger bg-surface-2 p-4"
                  >
                    <div className="flex items-start gap-2 text-sm text-danger">
                      <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <p className="font-bold">Catatan verifikator</p>
                        <p className="text-text">{stage.catatan_verifikasi}</p>
                      </div>
                    </div>

                    {canEdit ? (
                      <ResubmitStageButton
                        idTahap={stage.id_tahap}
                        tahap={stageKey}
                        hasKompetisi={Boolean(detail.id_kompetisi)}
                        initialTanggal={stage.tanggal}
                        initialKodePeringkat={stage.kode_peringkat}
                        initialLabelPeringkat={stage.label_peringkat}
                        initialFiles={stage.T_Partisipasi_Berkas.map((b) => ({
                          jenis_berkas: b.jenis_berkas as EvidenceFileKind,
                          media: {
                            id_media: b.T_Media.id_media,
                            nama_berkas: b.T_Media.nama_berkas,
                            url: b.T_Media.url,
                            tipe_mime: b.T_Media.tipe_mime,
                            ukuran_byte: b.T_Media.ukuran_byte,
                          },
                        }))}
                      />
                    ) : null}
                  </div>
                ) : null}

                {/* Ringkasan capaian & poin saat terverifikasi */}
                {status === 'terverifikasi' ? (
                  <div className="rounded-control border border-border bg-surface-2 px-4 py-3 text-sm">
                    {stage.M_Capaian_Lomba ? (
                      <p className="text-text">
                        Capaian: <strong>{stage.M_Capaian_Lomba.nama}</strong>
                      </p>
                    ) : null}
                    {stage.status_poin === 'menunggu_penetapan' ? (
                      <p className="mt-1 text-xs text-muted">
                        Poin tahap ini menunggu penetapan PSDM.
                      </p>
                    ) : myPoints.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-3 text-xs">
                        {myPoints.map((pt, idx) => (
                          <span key={idx} className="font-bold text-accent-text tabular-nums">
                            +{pt.poin_didapat} poin ({pt.keterangan})
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-muted">Tahap terverifikasi tanpa poin.</p>
                    )}
                  </div>
                ) : null}

                {/* Daftar berkas bukti */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-muted">Berkas bukti</p>
                  <ul className="divide-y divide-border rounded-control border border-border bg-surface-2">
                    {stage.T_Partisipasi_Berkas.map((berkas) => {
                      const kind = berkas.jenis_berkas as EvidenceFileKind;
                      const isImage = berkas.T_Media.tipe_mime.startsWith('image/');
                      return (
                        <li
                          key={berkas.id_berkas}
                          className="flex items-center justify-between gap-3 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {isImage ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={berkas.T_Media.url}
                                alt={berkas.T_Media.nama_berkas}
                                loading="lazy"
                                className="h-10 w-10 shrink-0 rounded-control border border-border object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-border bg-surface-1 text-muted">
                                <IconFile size={18} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-text">
                                {EVIDENCE_FILE_LABELS[kind] ?? berkas.jenis_berkas}
                              </p>
                              <p className="truncate text-xs text-muted tabular-nums">
                                {berkas.T_Media.nama_berkas} ({formatFileSize(berkas.T_Media.ukuran_byte)})
                              </p>
                            </div>
                          </div>

                          <a
                            href={berkas.T_Media.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Buka ${berkas.T_Media.nama_berkas}`}
                            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-border bg-surface-1 px-3 text-xs font-bold text-text hover:border-border-strong"
                          >
                            <IconExternalLink size={14} />
                            <span>Buka</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>

        {/* Informasi lomba & anggota tim */}
        <aside className="space-y-4">
          <section
            aria-label="Detail lomba"
            className="space-y-3 rounded-surface border border-border bg-surface-1 p-5"
          >
            <h2 className="font-display text-base font-bold text-text">Informasi lomba</h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Periode</dt>
                <dd className="font-bold text-text">{detail.M_Periode.nama_periode}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Kategori</dt>
                <dd className="font-bold text-text">{detail.kategoriLabel}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Tingkat</dt>
                <dd className="font-bold text-text">{detail.tingkat}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Peserta</dt>
                <dd className="font-bold text-text">
                  {detail.jenis_peserta === 'tim' ? 'Tim' : 'Individu'}
                </dd>
              </div>
              {detail.judul_karya ? (
                <div className="space-y-1 border-t border-border pt-2">
                  <dt className="text-xs text-muted">Judul karya</dt>
                  <dd className="text-sm text-text">{detail.judul_karya}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section
            aria-label="Anggota tim"
            className="space-y-3 rounded-surface border border-border bg-surface-1 p-5"
          >
            <h2 className="font-display text-base font-bold text-text">Peserta tim</h2>
            <ul className="divide-y divide-border">
              {detail.T_Partisipasi_Anggota.map((member) => (
                <li key={member.id_partisipasi_anggota} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="text-sm font-bold text-text">{member.nama_anggota}</p>
                  <p className="text-xs text-muted">
                    {member.peran} —{' '}
                    {member.id_perisai ? member.id_perisai : 'Non-PERISAI (tanpa poin)'}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
