'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Alert,
  BottomSheet,
  Button,
  EmptyState,
  FormField,
  Input,
  Pagination,
  Textarea,
  paginateItems,
} from '@/components/ui';
import { STAGE_SHORT_LABELS } from '@/features/partisipasi/schema';
import { formatIsoDateId, formatWitaDate } from '@/lib/time';
import { setCustomPoints } from '../actions';
import type { PendingCustomPointStage, RecentPsdmPointDecision } from '../queries';

interface CustomPointsQueueProps {
  pending: PendingCustomPointStage[];
  recentDecisions: RecentPsdmPointDecision[];
}

export function CustomPointsQueue({ pending, recentDecisions }: CustomPointsQueueProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<PendingCustomPointStage | null>(null);
  const [poin, setPoin] = useState('10');
  const [alasan, setAlasan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [pendingPage, setPendingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  const pagedPending = paginateItems(pending, pendingPage, 10);
  const pagedHistory = paginateItems(recentDecisions, historyPage, 10);

  const poinId = useId();
  const alasanId = useId();

  function openSheet(stage: PendingCustomPointStage) {
    setSelected(stage);
    setPoin('10');
    setAlasan('');
    setError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setError(null);

    const parsedPoin = Number.parseInt(poin, 10);
    if (!Number.isInteger(parsedPoin) || parsedPoin < 0 || parsedPoin > 100) {
      setError('Masukkan nilai poin bulat antara 0 sampai 100.');
      return;
    }

    setIsPending(true);
    try {
      const res = await setCustomPoints({
        id_tahap: selected.id_tahap,
        poin: parsedPoin,
        alasan,
      });

      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }

      toast.success(
        parsedPoin > 0
          ? `Poin +${parsedPoin} ditetapkan untuk ${res.data.recipientsCount} anggota ber-PRN.`
          : 'Penetapan 0 poin berhasil dicatat.',
      );
      setSelected(null);
      router.refresh();
    } catch {
      const msg = 'Gagal menetapkan poin karena gangguan koneksi.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  }

  const prnMembers = selected
    ? selected.members.filter((m) => m.id_perisai !== null)
    : [];
  const previewPoints = Number.parseInt(poin, 10) || 0;

  return (
    <div className="space-y-8">
      {/* Daftar menunggu penetapan */}
      <section aria-label="Tahap menunggu penetapan poin" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-bold text-text">
            Menunggu penetapan ({pending.length})
          </h2>
        </div>

        {pending.length === 0 ? (
          <EmptyState message="Tidak ada capaian khusus yang menunggu penetapan poin PSDM saat ini." />
        ) : (
          <div className="space-y-4">
            <ul className="space-y-3">
              {pagedPending.items.map((stage) => {
              const eligibleCount = stage.members.filter((m) => m.id_perisai !== null).length;
              return (
                <li
                  key={stage.id_tahap}
                  className="flex flex-col gap-4 rounded-surface border border-border bg-surface-1 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-chip border border-accent-border bg-accent-subtle px-2.5 py-0.5 font-bold text-accent-text">
                        {STAGE_SHORT_LABELS[stage.tahap]}
                        {stage.label_peringkat ? ` — ${stage.label_peringkat}` : ''}
                      </span>
                      <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-text">
                        {stage.tingkat}
                      </span>
                      <span className="text-muted">{stage.kategoriLabel}</span>
                    </div>

                    <p className="font-display text-base font-bold text-text">
                      {stage.judul_kompetisi}
                    </p>

                    <p className="text-xs text-muted">
                      Pelapor: {stage.pelaporNama} ({stage.departemenNama}) — Tanggal{' '}
                      {formatIsoDateId(stage.tanggal)}
                    </p>
                    <p className="text-xs text-muted tabular-nums">
                      Penerima poin: {eligibleCount} anggota PERISAI aktif
                    </p>
                  </div>

                  <div className="shrink-0">
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={() => openSheet(stage)}
                    >
                      Tetapkan poin
                    </Button>
                  </div>
                </li>
              );
            })}
            </ul>
            <Pagination
              page={pagedPending.page}
              totalPages={pagedPending.totalPages}
              totalItems={pagedPending.total}
              pageSize={10}
              itemLabel="antrean penetapan"
              ariaLabel="Navigasi halaman antrean penetapan poin"
              onPageChange={setPendingPage}
            />
          </div>
        )}
      </section>

      {/* Riwayat penetapan terbaru */}
      <section aria-label="Riwayat penetapan poin PSDM" className="space-y-3">
        <h2 className="font-display text-base font-bold text-text">
          Riwayat penetapan terbaru ({recentDecisions.length})
        </h2>

        {recentDecisions.length === 0 ? (
          <EmptyState message="Belum ada riwayat penetapan poin khusus oleh PSDM." />
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-border rounded-surface border border-border bg-surface-1 px-5 py-2">
              {pagedHistory.items.map((item) => (
              <li
                key={item.id_poin}
                className="flex items-center justify-between gap-4 py-3.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-sm font-bold text-text">
                    {item.nama_penerima} ({item.id_perisai})
                  </p>
                  <p className="truncate text-xs text-muted">{item.keterangan}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {formatWitaDate(item.created_at)}
                  </p>
                </div>

                <span className="shrink-0 font-display text-base font-extrabold text-accent-text tabular-nums">
                  +{item.poin_didapat}
                </span>
              </li>
            ))}
            </ul>
            <Pagination
              page={pagedHistory.page}
              totalPages={pagedHistory.totalPages}
              totalItems={pagedHistory.total}
              pageSize={10}
              itemLabel="riwayat penetapan"
              ariaLabel="Navigasi halaman riwayat penetapan poin"
              onPageChange={setHistoryPage}
            />
          </div>
        )}
      </section>

      {/* Sheet penetapan poin */}
      <BottomSheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title="Tetapkan poin khusus"
        description={
          selected
            ? `${selected.judul_kompetisi} (${STAGE_SHORT_LABELS[selected.tahap]}${selected.label_peringkat ? ` — ${selected.label_peringkat}` : ''})`
            : undefined
        }
      >
        {selected ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <Alert variant="danger" title="Gagal menetapkan poin" onDismiss={() => setError(null)}>
                {error}
              </Alert>
            ) : null}

            <FormField
              id={poinId}
              label="Poin per anggota PERISAI"
              hint="Isi 0 jika capaian diputuskan tidak mendapat poin tambahan."
            >
              <Input
                id={poinId}
                type="number"
                min={0}
                max={100}
                step={1}
                value={poin}
                onChange={(e) => setPoin(e.target.value)}
                disabled={isPending}
                required
              />
            </FormField>

            <FormField
              id={alasanId}
              label="Alasan dan dasar penetapan"
              hint="Tercatat pada riwayat poin pengurus dan log audit."
            >
              <Textarea
                id={alasanId}
                rows={3}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Juara Harapan 1 tingkat nasional sesuai rapat evaluasi PSDM"
                disabled={isPending}
                required
              />
            </FormField>

            <div className="space-y-2 rounded-control border border-border bg-surface-2 p-3.5 text-xs">
              <p className="font-bold text-text">
                Pratinjau penerima ({prnMembers.length} anggota ber-PRN)
              </p>
              <ul className="space-y-1 text-muted">
                {selected.members.map((m, idx) => (
                  <li key={`${m.nama_anggota}-${idx}`} className="flex justify-between gap-2">
                    <span className="truncate">
                      {m.nama_anggota} ({m.peran})
                    </span>
                    <span className="shrink-0 font-bold text-text tabular-nums">
                      {m.id_perisai ? `+${Math.max(0, previewPoints)} poin` : 'Non-PERISAI (0)'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={isPending}
                onClick={() => setSelected(null)}
              >
                Batal
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={isPending}>
                {isPending ? 'Menyimpan...' : 'Simpan penetapan'}
              </Button>
            </div>
          </form>
        ) : null}
      </BottomSheet>
    </div>
  );
}
