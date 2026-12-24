'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  IconAlertTriangle,
  IconCalendar,
  IconCircleCheck,
  IconExternalLink,
  IconPlus,
} from '@/components/icons';
import { Alert, Button, Input, Pagination, Select, Textarea, paginateItems } from '@/components/ui';
import {
  createMentoringRequest,
  updateMentoringTaskProgress,
} from '@/features/mentoring/actions';
import type { MentoringRequestItem } from '@/features/mentoring/queries';
import {
  PENDAMPINGAN_JENIS_LABELS,
  PENDAMPINGAN_STATUS_LABELS,
  TUGAS_STATUS_LABELS,
  checkSopH14Warning,
  type PendampinganJenis,
  type TugasStatus,
} from '@/features/mentoring/schema';
import { cn } from '@/lib/cn';
import { formatWita } from '@/lib/time';

interface MemberMentoringViewProps {
  categories: Array<{ id_kategori: number; nama_kategori: string }>;
  myParticipations: Array<{ id_partisipasi: number; judul_kompetisi: string }>;
  requests: MentoringRequestItem[];
}

export function MemberMentoringView({
  categories,
  myParticipations,
  requests,
}: MemberMentoringViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showForm, setShowForm] = useState(requests.length === 0);

  const [nowEpoch] = useState(() => Math.floor(Date.now() / 1000));
  const [jenis, setJenis] = useState<PendampinganJenis>('mentor');
  const [judulLomba, setJudulLomba] = useState('');
  const [idKategori, setIdKategori] = useState(
    categories[0] ? String(categories[0].id_kategori) : '',
  );
  const [idPartisipasi, setIdPartisipasi] = useState('');
  const [targetSubmit, setTargetSubmit] = useState(() =>
    new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10),
  );
  const [linkDraft, setLinkDraft] = useState('');
  const [catatan, setCatatan] = useState('');
  const [taskLinks, setTaskLinks] = useState<Record<number, string>>({});
  const [page, setPage] = useState(1);
  const [actionAlert, setActionAlert] = useState<{
    variant: 'danger' | 'warning' | 'success';
    message: string;
  } | null>(null);

  const pagedRequests = paginateItems(requests, page, 10);

  const sopWarning = targetSubmit
    ? checkSopH14Warning(targetSubmit, nowEpoch)
    : { isLate: false, daysUntilSubmit: 14 };

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await createMentoringRequest({
          jenis,
          judul_lomba: judulLomba,
          id_kategori: idKategori ? Number(idKategori) : null,
          id_partisipasi: idPartisipasi ? Number(idPartisipasi) : null,
          target_submit: targetSubmit,
          link_draft_karya: linkDraft,
          catatan_pengaju: catatan,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        if (res.data.isLate) {
          const msg =
            'Permintaan terkirim dengan catatan melewati H-14 SOP. Kompres akan meninjau ketersediaan mentor.';
          setActionAlert({ variant: 'warning', message: msg });
          toast.warning(msg);
        } else {
          const msg = 'Permintaan mentor terkirim. Kompres akan menjadwalkan pendampingan.';
          setActionAlert({ variant: 'success', message: msg });
          toast.success(msg);
        }
        setJudulLomba('');
        setLinkDraft('');
        setCatatan('');
        setShowForm(false);
        router.refresh();
      } catch {
        const msg = 'Gagal mengirim permintaan mentor. Periksa koneksi lalu coba lagi.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleUpdateTask(idTugas: number, status: TugasStatus) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await updateMentoringTaskProgress({
          id_tugas: idTugas,
          status,
          link_hasil: taskLinks[idTugas] ?? '',
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        toast.success(`Status PR diubah menjadi ${TUGAS_STATUS_LABELS[status]}.`);
        router.refresh();
      } catch {
        const msg = 'Gagal memperbarui status PR.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  return (
    <div className="space-y-6">
      {actionAlert ? (
        <Alert
          variant={actionAlert.variant}
          title={
            actionAlert.variant === 'danger'
              ? 'Pengajuan gagal'
              : actionAlert.variant === 'warning'
                ? 'Terkirim dengan catatan SOP'
                : 'Berhasil'
          }
          onDismiss={() => setActionAlert(null)}
        >
          {actionAlert.message}
        </Alert>
      ) : null}

      <div className="flex justify-end">
        <Button
          type="button"
          variant={showForm ? 'secondary' : 'primary'}
          onClick={() => setShowForm((v) => !v)}
        >
          <IconPlus size={16} />
          <span>{showForm ? 'Tutup form' : 'Ajukan mentor'}</span>
        </Button>
      </div>

      {showForm ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-surface border border-border bg-surface-1 p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2 className="font-display text-base font-extrabold text-text">
              Ajukan permintaan mentor atau pendamping
            </h2>
            <p className="text-xs text-muted">
              Sesuai SOP Kompres F, ajukan paling lambat 14 hari sebelum tanggal submit disertai
              tautan draf karya bila sudah tersedia.
            </p>
          </div>

          {sopWarning.isLate ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-control border border-accent-border bg-accent-subtle p-3 text-xs text-accent-text"
            >
              <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>
                Peringatan SOP: tanggal submit kurang dari 14 hari lagi (
                {Math.max(0, sopWarning.daysUntilSubmit)} hari). Pengajuan tetap bisa dikirim,
                namun ketersediaan mentor menyesuaikan jadwal Kompres.
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="m-jenis" className="block text-xs font-bold text-text">
                Jenis pendampingan
              </label>
              <Select
                id="m-jenis"
                value={jenis}
                onChange={(e) => setJenis(e.target.value as PendampinganJenis)}
              >
                <option value="mentor">{PENDAMPINGAN_JENIS_LABELS.mentor}</option>
                <option value="pendamping_lomba">
                  {PENDAMPINGAN_JENIS_LABELS.pendamping_lomba}
                </option>
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-8">
              <label htmlFor="m-judul" className="block text-xs font-bold text-text">
                Judul lomba
              </label>
              <Input
                id="m-judul"
                value={judulLomba}
                onChange={(e) => setJudulLomba(e.target.value)}
                placeholder="Contoh: LKTIN Nasional UI 2027"
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="m-kategori" className="block text-xs font-bold text-text">
                Bidang lomba
              </label>
              <Select
                id="m-kategori"
                value={idKategori}
                onChange={(e) => setIdKategori(e.target.value)}
              >
                <option value="">Umum / Lainnya</option>
                {categories.map((c) => (
                  <option key={c.id_kategori} value={String(c.id_kategori)}>
                    {c.nama_kategori}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="m-submit" className="block text-xs font-bold text-text">
                Target tanggal submit
              </label>
              <Input
                id="m-submit"
                type="date"
                value={targetSubmit}
                onChange={(e) => setTargetSubmit(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="m-part" className="block text-xs font-bold text-text">
                Hubungkan ke lomba saya (opsional)
              </label>
              <Select
                id="m-part"
                value={idPartisipasi}
                onChange={(e) => setIdPartisipasi(e.target.value)}
              >
                <option value="">Belum dilaporkan di Lomba saya</option>
                {myParticipations.map((p) => (
                  <option key={p.id_partisipasi} value={String(p.id_partisipasi)}>
                    {p.judul_kompetisi}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-12">
              <label htmlFor="m-draft" className="block text-xs font-bold text-text">
                Tautan draf karya / Google Docs (opsional)
              </label>
              <Input
                id="m-draft"
                type="url"
                value={linkDraft}
                onChange={(e) => setLinkDraft(e.target.value)}
                placeholder="https://docs.google.com/..."
              />
            </div>

            <div className="space-y-1 sm:col-span-12">
              <label htmlFor="m-catatan" className="block text-xs font-bold text-text">
                Kebutuhan bimbingan & progres karya saat ini
              </label>
              <Textarea
                id="m-catatan"
                rows={3}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Jelaskan bagian yang ingin dibahas bersama mentor (mis. review abstrak, metode, atau pitch deck)."
                required
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Mengirim...' : 'Kirim permintaan mentor'}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Daftar permintaan & sesi */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-text">
          Riwayat pendampingan Anda ({requests.length})
        </h2>

        {pagedRequests.items.length === 0 ? (
          <div className="rounded-surface border border-border bg-surface-1 p-6 text-sm text-muted">
            Belum ada permintaan mentor. Ajukan permintaan minimal 14 hari sebelum tenggat submit.
          </div>
        ) : (
          pagedRequests.items.map((req) => (
            <article
              key={req.id_pendampingan}
              className="space-y-4 rounded-surface border border-border bg-surface-1 p-5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-extrabold text-text">
                      {req.judul_lomba}
                    </h3>
                    {req.melewati_batas_h14 ? (
                      <span className="rounded-chip border border-accent-border bg-accent-subtle px-2 py-0.5 text-xs font-bold text-accent-text">
                        Kurang dari H-14
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted">
                    {PENDAMPINGAN_JENIS_LABELS[req.jenis]} · Bidang {req.kategori_label} · Target
                    submit {req.target_submit}
                  </p>
                  <p className="text-sm text-text">
                    Mentor:{' '}
                    <span className="font-bold">
                      {req.nama_mentor
                        ? `${req.nama_mentor} (${req.bidang_mentor ?? '-'})`
                        : 'Menunggu penugasan Kompres'}
                    </span>
                  </p>
                </div>

                <span
                  className={cn(
                    'inline-flex shrink-0 items-center rounded-chip border px-2.5 py-0.5 text-xs font-bold',
                    req.status === 'selesai' && 'border-success bg-surface-2 text-success',
                    req.status === 'ditolak' && 'border-danger bg-surface-2 text-danger',
                    (req.status === 'dijadwalkan' || req.status === 'berjalan') &&
                      'border-accent-border bg-accent-subtle text-accent-text',
                    req.status === 'menunggu' && 'border-border bg-surface-2 text-muted',
                  )}
                >
                  {PENDAMPINGAN_STATUS_LABELS[req.status]}
                </span>
              </div>

              {req.catatan_kompres ? (
                <div className="rounded-control border border-border bg-bg p-3 text-xs text-text">
                  <span className="font-bold">Catatan Kompres:</span> {req.catatan_kompres}
                </div>
              ) : null}

              {/* Sesi & PR */}
              {req.sessions.length > 0 ? (
                <div className="space-y-3 border-t border-border pt-4">
                  <p className="text-xs font-bold text-muted">
                    Jadwal pertemuan dan PR ({req.sessions.length} sesi)
                  </p>
                  {req.sessions.map((sesi) => (
                    <div
                      key={sesi.id_sesi_pendampingan}
                      className="space-y-3 rounded-control border border-border bg-bg p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-text">
                          <IconCalendar size={15} className="text-accent-text" />
                          <span>
                            Pertemuan {sesi.pertemuan_ke} — {formatWita(sesi.tanggal_waktu)}
                          </span>
                        </div>
                        <span className="rounded-chip border border-border bg-surface-1 px-2.5 py-0.5 text-xs text-muted">
                          {sesi.mode === 'daring' ? 'Daring' : 'Luring'} · {sesi.status}
                        </span>
                      </div>

                      {sesi.lokasi_atau_tautan ? (
                        <p className="text-xs text-muted">
                          Lokasi / tautan:{' '}
                          {/^https?:\/\//i.test(sesi.lokasi_atau_tautan) ? (
                            <a
                              href={sesi.lokasi_atau_tautan}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-accent-text hover:underline"
                            >
                              <span>Buka tautan pertemuan</span>
                              <IconExternalLink size={12} />
                            </a>
                          ) : (
                            <span className="text-text">{sesi.lokasi_atau_tautan}</span>
                          )}
                        </p>
                      ) : null}

                      {sesi.ringkasan ? (
                        <p className="text-xs text-text">
                          <span className="font-bold">Ringkasan:</span> {sesi.ringkasan}
                        </p>
                      ) : null}

                      {sesi.tasks.length > 0 ? (
                        <div className="space-y-2 border-t border-border pt-2.5">
                          <p className="text-xs font-bold text-muted">PR / tindak lanjut sesi</p>
                          {sesi.tasks.map((task) => (
                            <div
                              key={task.id_tugas}
                              className="space-y-2 rounded-control border border-border bg-surface-1 p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-sm font-bold text-text">{task.judul_tugas}</p>
                                  <p className="text-xs text-muted">
                                    Tenggat: {task.tenggat}
                                    {task.deskripsi ? ` · ${task.deskripsi}` : ''}
                                  </p>
                                </div>
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-chip border px-2 py-0.5 text-xs font-bold',
                                    task.status === 'selesai'
                                      ? 'border-success bg-surface-2 text-success'
                                      : 'border-border bg-surface-2 text-muted',
                                  )}
                                >
                                  {task.status === 'selesai' ? <IconCircleCheck size={12} /> : null}
                                  <span>{TUGAS_STATUS_LABELS[task.status]}</span>
                                </span>
                              </div>

                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <Input
                                  aria-label={`Tautan hasil PR ${task.judul_tugas}`}
                                  type="url"
                                  value={taskLinks[task.id_tugas] ?? task.link_hasil}
                                  onChange={(e) =>
                                    setTaskLinks((prev) => ({
                                      ...prev,
                                      [task.id_tugas]: e.target.value,
                                    }))
                                  }
                                  placeholder="Tautan hasil revisi / draf (opsional)"
                                />
                                <div className="flex shrink-0 gap-1.5">
                                  {task.status !== 'proses' ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="secondary"
                                      disabled={isPending}
                                      onClick={() => handleUpdateTask(task.id_tugas, 'proses')}
                                    >
                                      Kerjakan
                                    </Button>
                                  ) : null}
                                  {task.status !== 'selesai' ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={isPending}
                                      onClick={() => handleUpdateTask(task.id_tugas, 'selesai')}
                                    >
                                      Tandai selesai
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </article>
          ))
        )}

        <Pagination
          page={pagedRequests.page}
          totalPages={pagedRequests.totalPages}
          totalItems={pagedRequests.total}
          pageSize={10}
          itemLabel="permintaan mentoring"
          ariaLabel="Navigasi halaman riwayat pendampingan"
          onPageChange={setPage}
        />
      </section>
    </div>
  );
}
