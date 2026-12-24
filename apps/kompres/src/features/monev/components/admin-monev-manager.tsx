'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconEye, IconPlus, IconSearch, IconShieldAlert } from '@/components/icons';
import {
  Alert,
  Button,
  Input,
  Pagination,
  ProportionBar,
  Select,
  Textarea,
  buttonVariants,
  paginateItems,
} from '@/components/ui';
import {
  createMonevSession,
  generateRaporMerahForSession,
  readSensitiveMonevNote,
  setMonevSessionStatus,
} from '@/features/monev/actions';
import {
  SESSION_STATUS_LABELS,
  type MonevIndicator,
  type MonevSessionStatus,
} from '@/features/monev/schema';
import { cn } from '@/lib/cn';
import { formatWitaDate } from '@/lib/time';
import { IndicatorPill } from './member-monev-view';

interface AdminSessionItem {
  id_sesi: number;
  nomor_monev: number;
  judul: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  tenggat_isi: number;
  tenggat_treatment_hari: number;
  batas_merah_maks: number;
  batas_kuning_maks: number;
  status: MonevSessionStatus;
  catatan: string | null;
  jumlah_respons: number;
  jumlah_merah: number;
  jumlah_kuning: number;
  jumlah_hijau: number;
  jumlah_rapor: number;
}

interface AdminMemberRow {
  id_perisai: string;
  nama_lengkap: string;
  departemen: string;
  jumlah_lomba: number;
  indikator: MonevIndicator;
  id_respons: number | null;
  kendala: string | null;
  rencana_berikutnya: string | null;
  butuh_pendampingan: boolean;
  dikirim_pada: number | null;
  has_sensitive_note: boolean;
}

interface AdminMonevManagerProps {
  sessions: AdminSessionItem[];
  selectedSession: AdminSessionItem | null;
  summary: {
    totalPengurus: number;
    sudahIsi: number;
    belumIsi: number;
    merah: number;
    kuning: number;
    hijau: number;
  };
  members: AdminMemberRow[];
  canManage: boolean;
  canReadSensitive: boolean;
}

export function AdminMonevManager({
  sessions,
  selectedSession,
  summary,
  members,
  canManage,
  canReadSensitive,
}: AdminMonevManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showCreateForm, setShowCreateForm] = useState(sessions.length === 0);
  const [filterMode, setFilterMode] = useState<'semua' | 'belum' | 'merah' | 'kuning' | 'hijau'>(
    'semua',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [actionAlert, setActionAlert] = useState<{
    variant: 'danger' | 'success';
    message: string;
  } | null>(null);
  const [revealedNotes, setRevealedNotes] = useState<
    Record<number, Array<{ id_catatan: number; isi_catatan: string; created_at: number }>>
  >({});

  const nextNomor = (sessions[0]?.nomor_monev ?? 0) + 1;
  const [todayYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [nomorMonev, setNomorMonev] = useState(String(nextNomor));
  const [judul, setJudul] = useState(`Monev Ke-${nextNomor} (2 Bulanan)`);
  const [tanggalMulai, setTanggalMulai] = useState(todayYmd);
  const [tanggalSelesai, setTanggalSelesai] = useState(todayYmd);
  const [tenggatIsiDate, setTenggatIsiDate] = useState(todayYmd);
  const [catatan, setCatatan] = useState('');

  const q = searchQuery.trim().toLowerCase();
  const filteredMembers = members.filter((m) => {
    if (filterMode === 'belum' && m.id_respons !== null) return false;
    if (filterMode === 'merah' && m.indikator !== 'merah') return false;
    if (filterMode === 'kuning' && m.indikator !== 'kuning') return false;
    if (filterMode === 'hijau' && m.indikator !== 'hijau') return false;
    if (
      q &&
      !m.nama_lengkap.toLowerCase().includes(q) &&
      !m.id_perisai.toLowerCase().includes(q) &&
      !m.departemen.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const pagedMembers = paginateItems(filteredMembers, page, 10);

  function handleCreateSession(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await createMonevSession({
          nomor_monev: Number(nomorMonev),
          judul,
          tanggal_mulai: tanggalMulai,
          tanggal_selesai: tanggalSelesai,
          tenggat_isi_date: tenggatIsiDate,
          tenggat_treatment_hari: 14,
          batas_merah_maks: 1,
          batas_kuning_maks: 2,
          catatan,
          langsung_buka: true,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const okMsg = 'Sesi monev dibuat dan langsung dibuka.';
        setActionAlert({ variant: 'success', message: okMsg });
        toast.success(okMsg);
        setShowCreateForm(false);
        router.push(`/kompres/monev?sesi=${res.data.id_sesi}`);
        router.refresh();
      } catch {
        const msg = 'Gagal membuat sesi monev karena gangguan koneksi.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleStatusChange(idSesi: number, status: MonevSessionStatus) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await setMonevSessionStatus({ id_sesi: idSesi, status });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const okMsg = `Status sesi diubah menjadi ${SESSION_STATUS_LABELS[status]}.`;
        setActionAlert({ variant: 'success', message: okMsg });
        toast.success(okMsg);
        router.refresh();
      } catch {
        const msg = 'Gagal mengubah status sesi monev.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleGenerateRapor(idSesi: number) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await generateRaporMerahForSession(idSesi);
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const okMsg = `Rapor Merah diterbitkan: ${res.data.created} pengurus baru masuk Treatment H+14 (total ${res.data.totalMerah} indikator Merah).`;
        setActionAlert({ variant: 'success', message: okMsg });
        toast.success(okMsg);
        router.refresh();
      } catch {
        const msg = 'Gagal menerbitkan Rapor Merah. Coba ulangi beberapa saat lagi.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleRevealSensitive(idRespons: number) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await readSensitiveMonevNote(idRespons);
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        setRevealedNotes((prev) => ({ ...prev, [idRespons]: res.data.notes }));
        toast.info('Catatan sensitif dibuka. Akses ini tercatat di log audit.');
      } catch {
        const msg = 'Gagal membuka catatan sensitif.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Bar aksi atas */}
      {actionAlert ? (
        <Alert
          variant={actionAlert.variant}
          title={actionAlert.variant === 'danger' ? 'Aksi gagal' : 'Berhasil'}
          onDismiss={() => setActionAlert(null)}
        >
          {actionAlert.message}
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {sessions.length > 0 ? (
            <div className="w-64">
              <Select
                aria-label="Pilih sesi monev"
                value={selectedSession ? String(selectedSession.id_sesi) : ''}
                onChange={(e) => router.push(`/kompres/monev?sesi=${e.target.value}`)}
              >
                {sessions.map((s) => (
                  <option key={s.id_sesi} value={String(s.id_sesi)}>
                    #{s.nomor_monev} — {s.judul} ({SESSION_STATUS_LABELS[s.status]})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <Link
            href="/kompres/monev/rapor-merah"
            className={buttonVariants({ variant: 'secondary', size: 'md' })}
          >
            <IconShieldAlert size={16} />
            <span>Buka Rapor Merah</span>
          </Link>
        </div>

        {canManage ? (
          <Button
            type="button"
            variant={showCreateForm ? 'secondary' : 'primary'}
            onClick={() => setShowCreateForm((v) => !v)}
          >
            <IconPlus size={16} />
            <span>{showCreateForm ? 'Tutup form sesi' : 'Buat sesi monev'}</span>
          </Button>
        ) : null}
      </div>

      {/* Form buat sesi monev */}
      {canManage && showCreateForm ? (
        <form
          onSubmit={handleCreateSession}
          className="space-y-4 rounded-surface border border-border bg-surface-1 p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2 className="font-display text-base font-extrabold text-text">
              Buat sesi monev baru
            </h2>
            <p className="text-xs text-muted">
              Patokan indikator baku: Merah (0–1 lomba), Kuning (2 lomba), Hijau (≥ 3 lomba). Masa
              Treatment Rapor Merah: 14 hari (-25 poin otomatis jika gagal).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-3">
              <label htmlFor="sesi-nomor" className="block text-xs font-bold text-text">
                Nomor monev
              </label>
              <Input
                id="sesi-nomor"
                type="number"
                min={1}
                max={12}
                value={nomorMonev}
                onChange={(e) => setNomorMonev(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-9">
              <label htmlFor="sesi-judul" className="block text-xs font-bold text-text">
                Judul sesi
              </label>
              <Input
                id="sesi-judul"
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="sesi-mulai" className="block text-xs font-bold text-text">
                Jendela mulai
              </label>
              <Input
                id="sesi-mulai"
                type="date"
                value={tanggalMulai}
                onChange={(e) => setTanggalMulai(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="sesi-selesai" className="block text-xs font-bold text-text">
                Jendela selesai
              </label>
              <Input
                id="sesi-selesai"
                type="date"
                value={tanggalSelesai}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="sesi-tenggat" className="block text-xs font-bold text-text">
                Tenggat pengisian
              </label>
              <Input
                id="sesi-tenggat"
                type="date"
                value={tenggatIsiDate}
                onChange={(e) => setTenggatIsiDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-12">
              <label htmlFor="sesi-catatan" className="block text-xs font-bold text-text">
                Catatan sesi (opsional)
              </label>
              <Textarea
                id="sesi-catatan"
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Instruksi singkat untuk pengurus saat mengisi monev."
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Menyimpan...' : 'Buat dan buka sesi'}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Kontrol sesi terpilih */}
      {selectedSession ? (
        <section className="rounded-surface border border-border bg-surface-1 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-extrabold text-text">
                  {selectedSession.judul}
                </h2>
                <span
                  className={cn(
                    'rounded-chip border px-2.5 py-0.5 text-xs font-bold',
                    selectedSession.status === 'dibuka'
                      ? 'border-accent-border bg-accent-subtle text-accent-text'
                      : 'border-border bg-surface-2 text-muted',
                  )}
                >
                  {SESSION_STATUS_LABELS[selectedSession.status]}
                </span>
              </div>
              <p className="text-xs text-muted">
                Jendela {selectedSession.tanggal_mulai} s.d. {selectedSession.tanggal_selesai} ·
                Tenggat isi {formatWitaDate(selectedSession.tenggat_isi)} · Rapor Merah diterbitkan:{' '}
                <span className="font-bold text-text tabular-nums">
                  {selectedSession.jumlah_rapor}
                </span>
              </p>
            </div>

            {canManage ? (
              <div className="flex flex-wrap items-center gap-2">
                {selectedSession.status !== 'dibuka' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => handleStatusChange(selectedSession.id_sesi, 'dibuka')}
                  >
                    Buka sesi
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => handleStatusChange(selectedSession.id_sesi, 'ditutup')}
                  >
                    Tutup sesi
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={isPending}
                  onClick={() => handleGenerateRapor(selectedSession.id_sesi)}
                >
                  Terbitkan Rapor Merah (0–{selectedSession.batas_merah_maks} lomba)
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* KPI + Grafik distribusi indikator */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 lg:col-span-5">
          <div className="rounded-surface border border-border bg-surface-1 p-4">
            <p className="text-xs text-muted">Sudah mengisi</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-text tabular-nums">
              {summary.sudahIsi}
              <span className="text-sm font-normal text-muted">/{summary.totalPengurus}</span>
            </p>
          </div>
          <div className="rounded-surface border border-border bg-surface-1 p-4">
            <p className="text-xs text-muted">Belum mengisi</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-accent-text tabular-nums">
              {summary.belumIsi}
            </p>
          </div>
          <div className="rounded-surface border border-border bg-surface-1 p-4">
            <p className="text-xs text-muted">Indikator Merah (0–1)</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-danger tabular-nums">
              {summary.merah}
            </p>
          </div>
          <div className="rounded-surface border border-border bg-surface-1 p-4">
            <p className="text-xs text-muted">Hijau (≥ 3 lomba)</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-success tabular-nums">
              {summary.hijau}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7">
          <ProportionBar
            title="Distribusi indikator pengurus aktif"
            subtitle="Berdasarkan jumlah lomba tercatat pada periode aktif"
            valueSuffix="pengurus"
            emptyMessage="Belum ada data pengurus aktif."
            segments={[
              { id: 'hijau', label: 'Hijau (≥ 3)', value: summary.hijau, tone: 'success' },
              { id: 'kuning', label: 'Kuning (2)', value: summary.kuning, tone: 'accent' },
              { id: 'merah', label: 'Merah (0–1)', value: summary.merah, tone: 'danger' },
            ]}
          />
        </div>
      </div>

      {/* Daftar status pengurus */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-lg font-bold text-text">
            Status pengurus ({filteredMembers.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <label htmlFor="monev-member-search" className="sr-only">
              Cari pengurus
            </label>
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
              <IconSearch size={16} />
            </span>
            <Input
              id="monev-member-search"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, PRN, atau departemen"
              className="pl-9"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['semua', 'Semua'],
              ['belum', 'Belum isi'],
              ['merah', 'Merah (0–1)'],
              ['kuning', 'Kuning (2)'],
              ['hijau', 'Hijau (≥ 3)'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilterMode(key);
                setPage(1);
              }}
              className={cn(
                'min-h-9 rounded-chip border px-3 text-xs font-bold transition-colors',
                filterMode === key
                  ? 'border-accent-border bg-accent-subtle text-accent-text'
                  : 'border-border bg-surface-1 text-muted hover:text-text',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="divide-y divide-border rounded-surface border border-border bg-surface-1">
          {pagedMembers.items.length === 0 ? (
            <p className="p-5 text-sm text-muted">Tidak ada pengurus pada filter ini.</p>
          ) : (
            pagedMembers.items.map((m) => {
              const openedNotes = m.id_respons ? revealedNotes[m.id_respons] : undefined;
              return (
                <div key={m.id_perisai} className="space-y-2 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-text">
                        {m.nama_lengkap}{' '}
                        <span className="font-body text-xs font-normal text-muted">
                          ({m.id_perisai})
                        </span>
                      </p>
                      <p className="text-xs text-muted">
                        {m.departemen} · {m.jumlah_lomba} lomba ·{' '}
                        {m.id_respons
                          ? `Sudah isi (${m.dikirim_pada ? formatWitaDate(m.dikirim_pada) : '-'})`
                          : 'Belum mengisi'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {m.butuh_pendampingan ? (
                        <span className="rounded-chip border border-accent-border bg-accent-subtle px-2.5 py-0.5 text-xs font-bold text-accent-text">
                          Butuh mentor
                        </span>
                      ) : null}
                      <IndicatorPill indikator={m.indikator} />
                    </div>
                  </div>

                  {m.kendala ? (
                    <p className="text-xs text-muted">
                      <span className="font-bold text-text">Kendala:</span> {m.kendala}
                    </p>
                  ) : null}

                  {m.has_sensitive_note && m.id_respons && canReadSensitive ? (
                    <div className="pt-1">
                      {openedNotes ? (
                        <div className="space-y-1 rounded-control border border-border bg-surface-2 p-3 text-xs">
                          <p className="font-bold text-text">Catatan sensitif (teraudit):</p>
                          {openedNotes.map((n) => (
                            <p key={n.id_catatan} className="text-text">
                              {n.isi_catatan}
                            </p>
                          ))}
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleRevealSensitive(m.id_respons!)}
                        >
                          <IconEye size={14} />
                          <span>Buka catatan sensitif (diaudit)</span>
                        </Button>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <Pagination
          page={pagedMembers.page}
          totalPages={pagedMembers.totalPages}
          totalItems={pagedMembers.total}
          pageSize={10}
          itemLabel="pengurus"
          ariaLabel="Navigasi halaman status monev pengurus"
          onPageChange={setPage}
        />
      </section>
    </div>
  );
}
