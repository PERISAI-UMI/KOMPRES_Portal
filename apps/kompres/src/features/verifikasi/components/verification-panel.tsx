'use client';

import { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  IconAlertTriangle,
  IconCheck,
  IconExternalLink,
  IconFile,
} from '@/components/icons';
import {
  BottomSheet,
  Button,
  FormField,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
  formatFileSize,
} from '@/components/ui';
import {
  EVIDENCE_FILE_LABELS,
  STAGE_SHORT_LABELS,
  type EvidenceFileKind,
} from '@/features/partisipasi/schema';
import { cn } from '@/lib/cn';
import { formatIsoDateId } from '@/lib/time';
import { verifyStage } from '../actions';
import type { getVerificationDetail } from '../queries';
import { computeStagePointsPlan } from '../rules';

type VerificationDetailData = NonNullable<Awaited<ReturnType<typeof getVerificationDetail>>>;

interface VerificationPanelProps {
  detail: VerificationDetailData;
}

/**
 * Panel tinjau verifikasi:
 * - Desktop: dua panel berdampingan (Data & keputusan kiri, Pratinjau bukti kanan).
 * - HP: tab [ Data ][ Bukti ] dengan bar keputusan lengket di bawah.
 */
export function VerificationPanel({ detail }: VerificationPanelProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [mobileTab, setMobileTab] = useState<'data' | 'bukti'>('data');
  const [selectedCapaianId, setSelectedCapaianId] = useState<string>(
    detail.suggestedCapaianId ? String(detail.suggestedCapaianId) : '',
  );
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState(detail.catatan_verifikasi ?? '');
  const [actionError, setActionError] = useState<string | null>(null);

  const capaianSelectId = useId();
  const rejectNoteId = useId();

  const selectedCapaian = useMemo(
    () =>
      detail.capaianOptions.find((c) => String(c.id_capaian) === selectedCapaianId) ?? null,
    [detail.capaianOptions, selectedCapaianId],
  );

  const pointsPreview = useMemo(() => {
    if (!selectedCapaian) return null;
    return computeStagePointsPlan({
      capaian: selectedCapaian,
      jenisPeserta: detail.jenis_peserta,
      judulKompetisi: detail.judul_kompetisi,
      members: detail.members,
      alreadyHasTeamLeaderBonus: detail.alreadyHasTeamLeaderBonus,
    });
  }, [
    selectedCapaian,
    detail.jenis_peserta,
    detail.judul_kompetisi,
    detail.members,
    detail.alreadyHasTeamLeaderBonus,
  ]);

  const activeFile = detail.berkas[selectedFileIdx] ?? detail.berkas[0] ?? null;

  async function handleApprove() {
    setActionError(null);
    const idCapaian = Number.parseInt(selectedCapaianId, 10);
    if (!idCapaian) {
      setActionError('Pilih capaian dari katalog SOP terlebih dahulu.');
      return;
    }

    setIsPending(true);
    try {
      const res = await verifyStage({
        id_tahap: detail.id_tahap,
        keputusan: 'setujui',
        id_capaian: idCapaian,
      });

      if (!res.ok) {
        setActionError(res.error);
        return;
      }

      toast.success('Disetujui. Poin sudah ditambahkan.');
      router.push('/kompres/verifikasi');
    } finally {
      setIsPending(false);
    }
  }

  async function handleReject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    if (rejectNote.trim().length < 10) {
      setActionError('Catatan penolakan minimal 10 karakter.');
      return;
    }

    setIsPending(true);
    try {
      const res = await verifyStage({
        id_tahap: detail.id_tahap,
        keputusan: 'tolak',
        catatan_verifikasi: rejectNote.trim(),
      });

      if (!res.ok) {
        setActionError(res.error);
        return;
      }

      toast.success('Ditolak. Pelapor bisa memperbaiki dan mengirim ulang.');
      setRejectOpen(false);
      router.push('/kompres/verifikasi');
    } finally {
      setIsPending(false);
    }
  }

  const isAlreadyVerified = detail.status_verifikasi === 'terverifikasi';

  return (
    <main className="space-y-5 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title={detail.judul_kompetisi}
        description={`${detail.pelaporNama} (${detail.departemenNama})`}
        backHref="/kompres/verifikasi"
        backLabel="Antrean verifikasi"
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-chip border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-text">
              {STAGE_SHORT_LABELS[detail.tahap]}
            </span>
            <StatusBadge status={detail.status_verifikasi} />
          </div>
        }
      />

      {detail.isSelfInvolved ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-surface border border-danger bg-surface-2 p-4 text-sm text-danger"
        >
          <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>
            Laporan ini melibatkan Anda sebagai pelapor atau anggota tim. Sesuai aturan verifikasi,
            minta rekan verifikator Kompres lain untuk memeriksa dan memutuskan laporan ini.
          </p>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-control border border-danger bg-surface-2 px-4 py-3 text-sm text-danger"
        >
          {actionError}
        </div>
      ) : null}

      {/* Tab HP: Data / Bukti */}
      <div
        role="tablist"
        aria-label="Tampilan tinjau di HP"
        className="grid grid-cols-2 gap-2 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'data'}
          onClick={() => setMobileTab('data')}
          className={cn(
            'min-h-11 rounded-control border text-sm font-bold',
            mobileTab === 'data'
              ? 'border-accent-border bg-accent-subtle text-accent-text'
              : 'border-border bg-surface-1 text-muted',
          )}
        >
          Data & keputusan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'bukti'}
          onClick={() => setMobileTab('bukti')}
          className={cn(
            'min-h-11 rounded-control border text-sm font-bold',
            mobileTab === 'bukti'
              ? 'border-accent-border bg-accent-subtle text-accent-text'
              : 'border-border bg-surface-1 text-muted',
          )}
        >
          Bukti ({detail.berkas.length})
        </button>
      </div>

      {/* Dua panel di desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* PANEL KIRI: DATA & KEPUTUSAN */}
        <div className={cn('space-y-5', mobileTab !== 'data' && 'hidden lg:block')}>
          <section
            aria-label="Detail laporan"
            className="space-y-3 rounded-surface border border-border bg-surface-1 p-5"
          >
            <h2 className="font-display text-base font-bold text-text">Data laporan</h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Tahap</dt>
                <dd className="font-bold text-text">
                  {STAGE_SHORT_LABELS[detail.tahap]}
                  {detail.label_peringkat ? ` — ${detail.label_peringkat}` : ''}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Tanggal</dt>
                <dd className="font-bold text-text tabular-nums">
                  {formatIsoDateId(detail.tanggal)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Tingkat</dt>
                <dd className="font-bold text-text">{detail.tingkat}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Kategori</dt>
                <dd className="font-bold text-text">
                  {detail.kategoriLabel}
                  {detail.isKategoriUtama ? ' (Bidang utama)' : ' (Di luar bidang utama)'}
                </dd>
              </div>
              {detail.penyelenggara ? (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted">Penyelenggara</dt>
                  <dd className="text-right text-text">{detail.penyelenggara}</dd>
                </div>
              ) : null}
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
            <h2 className="font-display text-base font-bold text-text">
              Peserta ({detail.jenis_peserta === 'tim' ? `Tim, ${detail.members.length} orang` : 'Individu'})
            </h2>
            <ul className="divide-y divide-border">
              {detail.members.map((m, idx) => (
                <li key={`${m.id_perisai ?? 'ext'}-${idx}`} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-sm">
                  <div>
                    <p className="font-bold text-text">{m.nama_anggota}</p>
                    <p className="text-xs text-muted">
                      {m.peran} — {m.id_perisai ?? 'Non-PERISAI (tanpa poin)'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Keputusan verifikasi */}
          <section
            aria-label="Keputusan verifikasi"
            className="space-y-4 rounded-surface border border-border bg-surface-1 p-5"
          >
            <h2 className="font-display text-base font-bold text-text">Pilihan capaian & poin</h2>

            <FormField
              id={capaianSelectId}
              label="Capaian sesuai katalog SOP"
              hint="Sistem menyarankan capaian awal; keputusan akhir berada pada verifikator."
            >
              <Select
                id={capaianSelectId}
                value={selectedCapaianId}
                onChange={(e) => setSelectedCapaianId(e.target.value)}
                disabled={isPending || detail.isSelfInvolved}
              >
                <option value="">Pilih capaian SOP</option>
                {detail.capaianOptions.map((c) => {
                  const poinText =
                    c.poin === null ? 'Ditetapkan PSDM' : c.poin > 0 ? `+${c.poin} poin` : '0 poin';
                  return (
                    <option key={c.id_capaian} value={String(c.id_capaian)}>
                      [{STAGE_SHORT_LABELS[c.tahap as keyof typeof STAGE_SHORT_LABELS] ?? c.tahap}] {c.nama} ({poinText} / SOP {c.sop_ref})
                    </option>
                  );
                })}
              </Select>
            </FormField>

            {/* Pratinjau poin per anggota */}
            {pointsPreview ? (
              <div className="space-y-2 rounded-control border border-border bg-surface-2 p-4">
                <p className="text-xs font-bold text-muted">Pratinjau poin yang akan diberikan</p>

                {pointsPreview.status_poin === 'menunggu_penetapan' ? (
                  <p className="text-sm text-text">
                    Status poin menjadi <strong>Menunggu penetapan PSDM</strong> (tidak ada baris
                    poin capaian sampai PSDM menetapkan).
                  </p>
                ) : null}

                {pointsPreview.entries.length === 0 ? (
                  <p className="text-sm text-muted">Tidak ada penambahan poin pada tahap ini.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {pointsPreview.entries.map((entry, idx) => (
                      <li
                        key={`${entry.id_perisai}-${entry.jenis_poin}-${idx}`}
                        className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-text">{entry.nama_anggota}</p>
                          <p className="truncate text-xs text-muted">
                            {entry.jenis_poin === 'bonus_ketua_tim'
                              ? 'Bonus Ketua Tim (sekali per lomba tim)'
                              : 'Poin penuh capaian'}
                          </p>
                        </div>
                        <span className="shrink-0 font-display text-base font-extrabold text-accent-text tabular-nums">
                          +{entry.poin_didapat}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                variant="danger"
                size="lg"
                disabled={isPending || detail.isSelfInvolved}
                onClick={() => {
                  setActionError(null);
                  setRejectOpen(true);
                }}
              >
                {isAlreadyVerified ? 'Cabut dan tolak' : 'Tolak dan beri catatan'}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={isPending || detail.isSelfInvolved || !selectedCapaianId}
                onClick={() => void handleApprove()}
                className="flex-1"
              >
                <IconCheck size={18} />
                <span>
                  {isPending
                    ? 'Memproses...'
                    : isAlreadyVerified
                      ? 'Perbarui verifikasi'
                      : 'Setujui'}
                </span>
              </Button>
            </div>
          </section>
        </div>

        {/* PANEL KANAN: PRATINJAU BERKAS BUKTI */}
        <section
          aria-label="Pratinjau berkas bukti"
          className={cn(
            'space-y-4 rounded-surface border border-border bg-surface-1 p-5',
            mobileTab !== 'bukti' && 'hidden lg:block',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-text">
              Berkas bukti ({detail.berkas.length})
            </h2>
            {activeFile ? (
              <a
                href={activeFile.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-accent-text hover:underline"
              >
                <IconExternalLink size={14} />
                <span>Buka tab baru</span>
              </a>
            ) : null}
          </div>

          {detail.berkas.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {detail.berkas.map((b, idx) => {
                const label =
                  EVIDENCE_FILE_LABELS[b.jenis_berkas as EvidenceFileKind] ?? b.jenis_berkas;
                const active = idx === selectedFileIdx;
                return (
                  <button
                    key={b.id_berkas}
                    type="button"
                    onClick={() => setSelectedFileIdx(idx)}
                    className={cn(
                      'min-h-10 rounded-control border px-3 text-xs font-bold',
                      active
                        ? 'border-accent-border bg-accent-subtle text-accent-text'
                        : 'border-border bg-surface-2 text-muted hover:text-text',
                    )}
                  >
                    {label} ({idx + 1})
                  </button>
                );
              })}
            </div>
          ) : null}

          {activeFile ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-control border border-border bg-bg">
                {activeFile.tipe_mime.startsWith('image/') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeFile.url}
                    alt={activeFile.nama_berkas}
                    className="max-h-[520px] w-full object-contain"
                  />
                ) : activeFile.tipe_mime === 'application/pdf' ? (
                  <iframe
                    src={activeFile.url}
                    title={activeFile.nama_berkas}
                    className="h-[520px] w-full bg-bg"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted">
                    <IconFile size={28} />
                    <p className="text-sm">{activeFile.nama_berkas}</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span className="font-bold text-text">
                  {EVIDENCE_FILE_LABELS[activeFile.jenis_berkas as EvidenceFileKind] ??
                    activeFile.jenis_berkas}
                </span>
                <span className="tabular-nums">
                  {activeFile.nama_berkas} ({formatFileSize(activeFile.ukuran_byte)})
                </span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">Tidak ada berkas bukti yang dilampirkan.</p>
          )}
        </section>
      </div>

      {/* BottomSheet penolakan / pencabutan verifikasi */}
      <BottomSheet
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={isAlreadyVerified ? 'Cabut verifikasi dan tolak' : 'Tolak laporan tahap'}
        description={
          isAlreadyVerified
            ? 'Mencabut verifikasi akan membatalkan poin tahap ini (dan menghapus prestasi terkait jika tahap pemenang) agar pelapor dapat memperbaiki.'
            : 'Tuliskan alasan yang jelas agar pelapor tahu bagian mana yang harus diperbaiki.'
        }
      >
        <form onSubmit={(e) => void handleReject(e)} className="space-y-4">
          <FormField
            id={rejectNoteId}
            label="Catatan penolakan"
            hint="Minimal 10 karakter. Catatan ini akan dikirimkan kepada pelapor dan tim."
          >
            <Textarea
              id={rejectNoteId}
              rows={4}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Contoh: Sertifikat yang diunggah terpotong dan nama penyelenggara tidak terbaca. Unggah ulang sertifikat penuh."
              disabled={isPending}
              required
            />
          </FormField>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setRejectOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="lg"
              fullWidth
              disabled={isPending || rejectNote.trim().length < 10}
            >
              {isPending ? 'Memproses...' : 'Tolak dan beri catatan'}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </main>
  );
}
