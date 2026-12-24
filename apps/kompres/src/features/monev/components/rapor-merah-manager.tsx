'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconClock, IconShieldAlert } from '@/components/icons';
import { Alert, Button, Input, Pagination, Select, paginateItems } from '@/components/ui';
import {
  generateRaporMerahForSession,
  runTreatmentEvaluationNow,
  updateRaporMerahNote,
} from '@/features/monev/actions';
import {
  RAPOR_JENIS_LABELS,
  TREATMENT_HASIL_LABELS,
  type RaporJenis,
  type TreatmentHasil,
} from '@/features/monev/schema';
import { cn } from '@/lib/cn';
import { formatWitaDate } from '@/lib/time';

interface RaporItem {
  id_rapor: number;
  id_sesi: number;
  nomor_monev: number;
  judul_sesi: string;
  id_perisai: string;
  nama_lengkap: string;
  departemen: string;
  jenis_rapor: RaporJenis;
  jumlah_lomba_awal: number;
  jumlah_lomba_terakhir: number;
  dimulai_pada: number;
  tenggat_treatment: number;
  sisa_hari: number;
  hasil: TreatmentHasil;
  poin_sanksi: number;
  sanksi_diterapkan_pada: number | null;
  diselesaikan_pada: number | null;
  catatan: string;
}

interface RaporMerahManagerProps {
  sessions: Array<{ id_sesi: number; nomor_monev: number; judul: string }>;
  counts: {
    dalam_treatment: number;
    lulus_treatment: number;
    gagal_treatment: number;
    totalSanksi: number;
  };
  items: RaporItem[];
  canManage: boolean;
}

export function RaporMerahManager({
  sessions,
  counts,
  items,
  canManage,
}: RaporMerahManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [filterHasil, setFilterHasil] = useState<'semua' | TreatmentHasil>('semua');
  const [page, setPage] = useState(1);
  const [actionAlert, setActionAlert] = useState<{
    variant: 'danger' | 'success';
    message: string;
  } | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState(
    sessions[0] ? String(sessions[0].id_sesi) : '',
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>(() =>
    Object.fromEntries(items.map((i) => [i.id_rapor, i.catatan])),
  );

  const visibleItems =
    filterHasil === 'semua' ? items : items.filter((i) => i.hasil === filterHasil);
  const pagedItems = paginateItems(visibleItems, page, 10);

  function handleEvaluateNow() {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await runTreatmentEvaluationNow();
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const okMsg = `Evaluasi selesai: ${res.data.checked} dicek, ${res.data.passed} lulus Treatment, ${res.data.sanctioned} terkena sanksi -25 poin.`;
        setActionAlert({ variant: 'success', message: okMsg });
        toast.success(okMsg);
        router.refresh();
      } catch {
        const msg = 'Gagal menjalankan evaluasi Treatment H+14.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleGenerateFromSession() {
    const idSesi = Number(selectedSessionId);
    if (!idSesi) return;
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await generateRaporMerahForSession(idSesi);
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const okMsg = `Rapor Merah diperbarui: ${res.data.created} pengurus baru masuk Treatment H+14.`;
        setActionAlert({ variant: 'success', message: okMsg });
        toast.success(okMsg);
        router.refresh();
      } catch {
        const msg = 'Gagal menerbitkan Rapor Merah.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleSaveNote(idRapor: number) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await updateRaporMerahNote({
          id_rapor: idRapor,
          catatan: noteDrafts[idRapor] ?? '',
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        toast.success('Catatan tindak lanjut disimpan.');
        router.refresh();
      } catch {
        const msg = 'Gagal menyimpan catatan tindak lanjut.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Ringkasan KPI */}
      {actionAlert ? (
        <Alert
          variant={actionAlert.variant}
          title={actionAlert.variant === 'danger' ? 'Aksi gagal' : 'Berhasil'}
          onDismiss={() => setActionAlert(null)}
        >
          {actionAlert.message}
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-surface border border-border bg-surface-1 p-4">
          <p className="text-xs text-muted">Dalam Treatment H+14</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-accent-text tabular-nums">
            {counts.dalam_treatment}
          </p>
        </div>
        <div className="rounded-surface border border-border bg-surface-1 p-4">
          <p className="text-xs text-muted">Lulus Treatment</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-success tabular-nums">
            {counts.lulus_treatment}
          </p>
        </div>
        <div className="rounded-surface border border-border bg-surface-1 p-4">
          <p className="text-xs text-muted">Gagal (-25 poin)</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-danger tabular-nums">
            {counts.gagal_treatment}
          </p>
        </div>
        <div className="rounded-surface border border-border bg-surface-1 p-4">
          <p className="text-xs text-muted">Total sanksi otomatis</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-danger tabular-nums">
            {counts.totalSanksi} poin
          </p>
        </div>
      </div>

      {/* Panel aksi Kompres */}
      {canManage ? (
        <div className="flex flex-col gap-3 rounded-surface border border-border bg-surface-1 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {sessions.length > 0 ? (
              <>
                <div className="w-60">
                  <Select
                    aria-label="Pilih sesi monev untuk Rapor Merah"
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                  >
                    {sessions.map((s) => (
                      <option key={s.id_sesi} value={String(s.id_sesi)}>
                        #{s.nomor_monev} — {s.judul}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={isPending}
                  onClick={handleGenerateFromSession}
                >
                  Terbitkan Rapor Merah
                </Button>
              </>
            ) : (
              <p className="text-xs text-muted">
                Buat sesi monev terlebih dahulu di halaman Kelola Monev.
              </p>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isPending}
            onClick={handleEvaluateNow}
          >
            <IconClock size={15} />
            <span>Evaluasi H+14 sekarang</span>
          </Button>
        </div>
      ) : null}

      {/* Filter */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['semua', `Semua (${items.length})`],
            ['dalam_treatment', `Dalam Treatment (${counts.dalam_treatment})`],
            ['gagal_treatment', `Gagal / -25 poin (${counts.gagal_treatment})`],
            ['lulus_treatment', `Lulus (${counts.lulus_treatment})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setFilterHasil(key);
              setPage(1);
            }}
            className={cn(
              'min-h-9 rounded-chip border px-3 text-xs font-bold transition-colors',
              filterHasil === key
                ? 'border-accent-border bg-accent-subtle text-accent-text'
                : 'border-border bg-surface-1 text-muted hover:text-text',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Daftar Rapor Merah */}
      <div className="divide-y divide-border rounded-surface border border-border bg-surface-1">
        {pagedItems.items.length === 0 ? (
          <div className="flex items-center gap-3 p-6 text-sm text-muted">
            <IconShieldAlert size={18} />
            <span>Belum ada data Rapor Merah pada filter ini.</span>
          </div>
        ) : (
          pagedItems.items.map((item) => (
            <div key={item.id_rapor} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-0.5">
                  <p className="font-display text-base font-bold text-text">
                    {item.nama_lengkap}{' '}
                    <span className="font-body text-xs font-normal text-muted">
                      ({item.id_perisai})
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {item.departemen} · {item.judul_sesi} · {RAPOR_JENIS_LABELS[item.jenis_rapor]}
                  </p>
                  <p className="text-xs text-muted tabular-nums">
                    Lomba awal: {item.jumlah_lomba_awal} → Saat ini: {item.jumlah_lomba_terakhir} ·
                    Tenggat H+14: {formatWitaDate(item.tenggat_treatment)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {item.hasil === 'dalam_treatment' ? (
                    <span className="rounded-chip border border-accent-border bg-accent-subtle px-2.5 py-0.5 text-xs font-bold text-accent-text tabular-nums">
                      Sisa {item.sisa_hari} hari
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      'rounded-chip border px-2.5 py-0.5 text-xs font-bold',
                      item.hasil === 'dalam_treatment' && 'border-danger bg-surface-2 text-danger',
                      item.hasil === 'gagal_treatment' && 'border-danger bg-surface-2 text-danger',
                      item.hasil === 'lulus_treatment' &&
                        'border-success bg-surface-2 text-success',
                    )}
                  >
                    {TREATMENT_HASIL_LABELS[item.hasil]}
                  </span>
                </div>
              </div>

              {canManage ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    aria-label={`Catatan tindak lanjut untuk ${item.nama_lengkap}`}
                    value={noteDrafts[item.id_rapor] ?? ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [item.id_rapor]: e.target.value }))
                    }
                    placeholder="Catatan tindak lanjut PJ / penyerahan ke PSDM..."
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => handleSaveNote(item.id_rapor)}
                  >
                    Simpan catatan
                  </Button>
                </div>
              ) : item.catatan ? (
                <p className="text-xs text-muted">
                  <span className="font-bold text-text">Catatan:</span> {item.catatan}
                </p>
              ) : null}
            </div>
          ))
        )}
      </div>

      <Pagination
        page={pagedItems.page}
        totalPages={pagedItems.totalPages}
        totalItems={pagedItems.total}
        pageSize={10}
        itemLabel="rapor"
        ariaLabel="Navigasi halaman Rapor Merah"
        onPageChange={setPage}
      />
    </div>
  );
}
