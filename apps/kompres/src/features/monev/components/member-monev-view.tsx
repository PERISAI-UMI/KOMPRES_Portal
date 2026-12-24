'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  IconCircleCheck,
  IconClock,
  IconPlus,
  IconShieldAlert,
} from '@/components/icons';
import {
  Alert,
  Button,
  EmptyState,
  Pagination,
  Select,
  Textarea,
  buttonVariants,
  paginateItems,
} from '@/components/ui';
import { submitMonevResponse } from '@/features/monev/actions';
import {
  INDICATOR_LABELS,
  type MonevIndicator,
} from '@/features/monev/schema';
import { cn } from '@/lib/cn';
import { formatWitaDate } from '@/lib/time';

interface OpenSessionInfo {
  id_sesi: number;
  nomor_monev: number;
  judul: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  tenggat_isi: number;
  tenggat_treatment_hari: number;
  batas_merah_maks: number;
  batas_kuning_maks: number;
  catatan: string | null;
}

interface TeamComp {
  id_partisipasi: number;
  judul_kompetisi: string;
  tingkat: string;
  status_partisipasi: string;
}

interface ExistingResponse {
  id_respons: number;
  id_sesi: number;
  judul_sesi: string;
  nomor_monev: number;
  jumlah_lomba_sistem: number;
  indikator: MonevIndicator;
  kendala: string;
  rencana_berikutnya: string;
  butuh_pendampingan: boolean;
  catatan_umum: string;
  dikirim_pada: number;
}

interface MemberMonevViewProps {
  jumlahLombaPeriodeIni: number;
  indikatorSaatIni: MonevIndicator;
  openSession: OpenSessionInfo | null;
  existingOpenResponse: ExistingResponse | null;
  teamParticipations: TeamComp[];
  history: ExistingResponse[];
}

export function IndicatorPill({ indikator }: { indikator: MonevIndicator }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-chip border px-2.5 py-0.5 text-xs font-bold',
        indikator === 'merah' && 'border-danger bg-surface-2 text-danger',
        indikator === 'kuning' && 'border-accent-border bg-accent-subtle text-accent-text',
        indikator === 'hijau' && 'border-success bg-surface-2 text-success',
      )}
    >
      {INDICATOR_LABELS[indikator]}
    </span>
  );
}

export function MemberMonevView({
  jumlahLombaPeriodeIni,
  indikatorSaatIni,
  openSession,
  existingOpenResponse,
  teamParticipations,
  history,
}: MemberMonevViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [historyPage, setHistoryPage] = useState(1);
  const [formAlert, setFormAlert] = useState<{
    variant: 'danger' | 'warning' | 'success';
    message: string;
  } | null>(null);

  const pagedHistory = paginateItems(history, historyPage, 10);

  const [kendala, setKendala] = useState(existingOpenResponse?.kendala ?? '');
  const [rencana, setRencana] = useState(existingOpenResponse?.rencana_berikutnya ?? '');
  const [butuhPendampingan, setButuhPendampingan] = useState(
    existingOpenResponse?.butuh_pendampingan ?? false,
  );
  const [catatanUmum, setCatatanUmum] = useState(existingOpenResponse?.catatan_umum ?? '');
  const [catatanSensitif, setCatatanSensitif] = useState('');
  const [teamRatings, setTeamRatings] = useState<
    Record<number, { rating: number; progres: string }>
  >(() =>
    Object.fromEntries(
      teamParticipations.map((t) => [t.id_partisipasi, { rating: 4, progres: '' }]),
    ),
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!openSession) return;
    setFormAlert(null);

    startTransition(async () => {
      try {
        const ratingsPayload = teamParticipations.map((t) => ({
          id_partisipasi: t.id_partisipasi,
          rating_keaktifan: teamRatings[t.id_partisipasi]?.rating ?? 4,
          ringkasan_progres: teamRatings[t.id_partisipasi]?.progres ?? '',
        }));

        const res = await submitMonevResponse({
          id_sesi: openSession.id_sesi,
          kendala,
          rencana_berikutnya: rencana,
          butuh_pendampingan: butuhPendampingan,
          catatan_umum: catatanUmum,
          team_ratings: ratingsPayload,
          catatan_sensitif: catatanSensitif,
        });

        if (!res.ok) {
          setFormAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }

        if (res.data.enteredTreatment) {
          const warnMsg =
            'Monev terkirim. Status indikator Merah (0–1 lomba): masa Treatment H+14 aktif.';
          setFormAlert({ variant: 'warning', message: warnMsg });
          toast.warning(warnMsg);
        } else {
          const okMsg = 'Laporan monev berhasil disimpan.';
          setFormAlert({ variant: 'success', message: okMsg });
          toast.success(okMsg);
        }
        setCatatanSensitif('');
        router.refresh();
      } catch {
        const msg = 'Gagal mengirim laporan monev. Periksa koneksi lalu coba lagi.';
        setFormAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Ringkasan indikator partisipasi otomatis */}
      <section
        aria-label="Indikator partisipasi periode ini"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-surface border border-border bg-surface-1 p-4 sm:p-5">
          <p className="text-xs text-muted">Lomba tercatat periode ini</p>
          <p className="mt-1 font-display text-3xl font-extrabold text-text tabular-nums">
            {jumlahLombaPeriodeIni}
          </p>
          <p className="mt-1 text-xs text-muted">Terisi otomatis dari laporan Anda</p>
        </div>

        <div className="rounded-surface border border-border bg-surface-1 p-4 sm:p-5">
          <p className="text-xs text-muted">Status indikator</p>
          <div className="mt-2">
            <IndicatorPill indikator={indikatorSaatIni} />
          </div>
          <p className="mt-2 text-xs text-muted">
            Merah: 0–{openSession?.batas_merah_maks ?? 1} · Kuning:{' '}
            {(openSession?.batas_merah_maks ?? 1) + 1}–{openSession?.batas_kuning_maks ?? 2} ·
            Hijau: ≥ {(openSession?.batas_kuning_maks ?? 2) + 1} lomba
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-surface border border-border bg-surface-1 p-4 sm:p-5">
          <div className="space-y-1">
            <p className="text-xs text-muted">Tindakan cepat</p>
            <p className="text-sm text-text">
              Belum semua lomba masuk? Laporkan sekarang agar indikator terbarui otomatis.
            </p>
          </div>
          <div className="mt-3">
            <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
              <IconPlus size={15} />
              <span>Lapor lomba</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Form Monev aktif */}
      {openSession ? (
        <section
          aria-label="Form pengisian monev aktif"
          className="rounded-surface border border-border bg-surface-1 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-extrabold text-text">
                {openSession.judul}
              </h2>
              <p className="text-xs text-muted">
                Rentang data: {openSession.tanggal_mulai} s.d. {openSession.tanggal_selesai}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-muted">
              <IconClock size={15} />
              <span>Tenggat isi: {formatWitaDate(openSession.tenggat_isi)}</span>
            </div>
          </div>

          {existingOpenResponse ? (
            <div className="mt-4 flex items-center gap-2 rounded-control border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text">
              <IconCircleCheck size={17} className="shrink-0 text-success" />
              <span>
                Anda sudah mengisi monev ini pada {formatWitaDate(existingOpenResponse.dikirim_pada)}
                . Anda masih dapat memperbarui isian selama sesi dibuka.
              </span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {formAlert ? (
              <Alert
                variant={formAlert.variant}
                title={
                  formAlert.variant === 'danger'
                    ? 'Gagal menyimpan monev'
                    : formAlert.variant === 'warning'
                      ? 'Perhatian Treatment H+14'
                      : 'Monev tersimpan'
                }
                onDismiss={() => setFormAlert(null)}
              >
                {formAlert.message}
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="monev-kendala" className="block text-sm font-bold text-text">
                Kendala utama selama periode berjalan
              </label>
              <Textarea
                id="monev-kendala"
                value={kendala}
                onChange={(e) => setKendala(e.target.value)}
                rows={3}
                placeholder="Contoh: Kesulitan mencari rekan tim untuk KTI, atau bentrok jadwal kuliah."
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="monev-rencana" className="block text-sm font-bold text-text">
                Rencana keikutsertaan lomba berikutnya
              </label>
              <Textarea
                id="monev-rencana"
                value={rencana}
                onChange={(e) => setRencana(e.target.value)}
                rows={3}
                placeholder="Tuliskan lomba target dan perkiraan waktu pendaftaran dalam 2 bulan ke depan."
                required
              />
            </div>

            <div className="flex items-start gap-3 rounded-control border border-border bg-bg p-3.5">
              <input
                id="monev-butuh-mentor"
                type="checkbox"
                checked={butuhPendampingan}
                onChange={(e) => setButuhPendampingan(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]"
              />
              <label htmlFor="monev-butuh-mentor" className="cursor-pointer space-y-0.5 text-sm">
                <span className="block font-bold text-text">
                  Saya membutuhkan pendampingan / mentor dari Kompres
                </span>
                <span className="block text-xs text-muted">
                  Tandai bila Anda ingin dihubungi PJ Departemen atau dijadwalkan mentoring.
                </span>
              </label>
            </div>

            {teamParticipations.length > 0 ? (
              <div className="space-y-3 rounded-control border border-border bg-bg p-4">
                <div className="space-y-0.5">
                  <h3 className="font-display text-sm font-bold text-text">
                    Evaluasi keaktifan lomba tim
                  </h3>
                  <p className="text-xs text-muted">
                    Nilai keaktifan tim dari 1 (kurang aktif) sampai 5 (sangat aktif).
                  </p>
                </div>

                <div className="space-y-3">
                  {teamParticipations.map((team) => {
                    const current = teamRatings[team.id_partisipasi] ?? { rating: 4, progres: '' };
                    return (
                      <div
                        key={team.id_partisipasi}
                        className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-12"
                      >
                        <div className="sm:col-span-5">
                          <p className="text-sm font-bold text-text">{team.judul_kompetisi}</p>
                          <p className="text-xs text-muted">Tingkat {team.tingkat}</p>
                        </div>
                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`rating-${team.id_partisipasi}`}
                            className="mb-1 block text-xs font-bold text-muted"
                          >
                            Rating keaktifan
                          </label>
                          <Select
                            id={`rating-${team.id_partisipasi}`}
                            value={String(current.rating)}
                            onChange={(e) =>
                              setTeamRatings((prev) => ({
                                ...prev,
                                [team.id_partisipasi]: {
                                  ...current,
                                  rating: Number(e.target.value),
                                },
                              }))
                            }
                          >
                            <option value="5">5 — Sangat aktif</option>
                            <option value="4">4 — Aktif</option>
                            <option value="3">3 — Cukup</option>
                            <option value="2">2 — Kurang aktif</option>
                            <option value="1">1 — Pasif</option>
                          </Select>
                        </div>
                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`progres-${team.id_partisipasi}`}
                            className="mb-1 block text-xs font-bold text-muted"
                          >
                            Ringkasan progres (opsional)
                          </label>
                          <Textarea
                            id={`progres-${team.id_partisipasi}`}
                            rows={1}
                            value={current.progres}
                            onChange={(e) =>
                              setTeamRatings((prev) => ({
                                ...prev,
                                [team.id_partisipasi]: {
                                  ...current,
                                  progres: e.target.value,
                                },
                              }))
                            }
                            placeholder="Status pengerjaan tim"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="monev-catatan" className="block text-sm font-bold text-text">
                Catatan tambahan untuk Kompres (opsional)
              </label>
              <Textarea
                id="monev-catatan"
                value={catatanUmum}
                onChange={(e) => setCatatanUmum(e.target.value)}
                rows={2}
                placeholder="Saran atau masukan terkait informasi lomba dan pembinaan."
              />
            </div>

            <div className="space-y-1.5 rounded-control border border-border bg-bg p-4">
              <div className="flex items-center gap-2">
                <IconShieldAlert size={16} className="text-muted" />
                <label htmlFor="monev-sensitif" className="text-sm font-bold text-text">
                  Catatan sensitif internal tim (opsional, akses terbatas & diaudit)
                </label>
              </div>
              <p className="text-xs text-muted">
                Hanya dapat dibuka oleh pengurus Kompres berizin khusus dan setiap pembukaan
                tercatat di log audit.
              </p>
              <Textarea
                id="monev-sensitif"
                value={catatanSensitif}
                onChange={(e) => setCatatanSensitif(e.target.value)}
                rows={2}
                placeholder="Kosongkan jika tidak ada kendala sensitif internal tim."
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? 'Menyimpan...'
                  : existingOpenResponse
                    ? 'Simpan pembaruan monev'
                    : 'Kirim laporan monev'}
              </Button>
            </div>
          </form>
        </section>
      ) : (
        <EmptyState
          message="Belum ada sesi monev yang sedang dibuka saat ini."
          actionLabel="Lapor lomba"
          actionHref="/lapor/baru"
        />
      )}

      {/* Riwayat Monev */}
      <section aria-label="Riwayat pengisian monev" className="space-y-3">
        <h2 className="font-display text-lg font-bold text-text">Riwayat monev Anda</h2>
        {history.length === 0 ? (
          <div className="rounded-surface border border-border bg-surface-1 p-5 text-sm text-muted">
            Belum ada riwayat pengisian monev pada periode ini.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-border rounded-surface border border-border bg-surface-1">
              {pagedHistory.items.map((item) => (
                <div key={item.id_respons} className="space-y-2 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-base font-bold text-text">
                        {item.judul_sesi}
                      </p>
                      <p className="text-xs text-muted">
                        Dikirim {formatWitaDate(item.dikirim_pada)} · Tercatat{' '}
                        {item.jumlah_lomba_sistem} lomba
                      </p>
                    </div>
                    <IndicatorPill indikator={item.indikator} />
                  </div>
                  <p className="text-sm text-text">
                    <span className="font-bold">Kendala:</span> {item.kendala}
                  </p>
                  <p className="text-sm text-muted">
                    <span className="font-bold text-text">Rencana:</span> {item.rencana_berikutnya}
                  </p>
                </div>
              ))}
            </div>

            <Pagination
              page={pagedHistory.page}
              totalPages={pagedHistory.totalPages}
              totalItems={pagedHistory.total}
              pageSize={10}
              itemLabel="riwayat monev"
              ariaLabel="Navigasi halaman riwayat monev"
              onPageChange={setHistoryPage}
            />
          </div>
        )}
      </section>
    </div>
  );
}
