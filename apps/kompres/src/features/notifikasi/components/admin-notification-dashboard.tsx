'use client';

import { useId, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconAlertTriangle, IconPlus } from '@/components/icons';
import {
  Alert,
  BottomSheet,
  Button,
  EmptyState,
  FormField,
  HorizontalBarChart,
  Input,
  PageHeader,
  Pagination,
  ProportionBar,
  Textarea,
  buttonVariants,
  paginateItems,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatWita } from '@/lib/time';
import {
  markEmailProblem,
  requeueFailedNotification,
  runEmailQueueNow,
} from '../actions';
import type { getNotificationAdminDashboard } from '../queries';

type DashboardData = Awaited<ReturnType<typeof getNotificationAdminDashboard>>;

const EMAIL_STATUS_LABELS: Record<string, string> = {
  antre: 'Dalam antrean',
  terkirim: 'Diterima server surat',
  gagal: 'Gagal',
  dibatalkan: 'Dibatalkan',
};

export function AdminNotificationDashboard({ data }: { data: DashboardData }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<'antrean' | 'gagal' | 'bermasalah'>('antrean');
  const [outboxPage, setOutboxPage] = useState(1);
  const [failedPage, setFailedPage] = useState(1);
  const [problemPage, setProblemPage] = useState(1);
  const [problemOpen, setProblemOpen] = useState(false);

  const pagedOutbox = paginateItems(data.recentOutbox, outboxPage, 10);
  const pagedFailed = paginateItems(data.failedRows, failedPage, 10);
  const pagedProblems = paginateItems(data.problemEmails, problemPage, 10);
  const [problemEmail, setProblemEmail] = useState('');
  const [problemReason, setProblemReason] = useState('');
  const [problemError, setProblemError] = useState<string | null>(null);

  const emailInputId = useId();
  const reasonInputId = useId();

  function handleRunQueue() {
    startTransition(async () => {
      const res = await runEmailQueueNow();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const s = res.data;
      toast.success(
        `Antrean diproses: ${s.sent} terkirim, ${s.retried} dijadwal ulang, ${s.failed} gagal, ${s.skipped} ditahan.`,
      );
      router.refresh();
    });
  }

  function handleRequeue(id: number) {
    startTransition(async () => {
      const res = await requeueFailedNotification(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Email dikembalikan ke antrean.');
      router.refresh();
    });
  }

  function handleSaveProblem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblemError(null);
    startTransition(async () => {
      const res = await markEmailProblem({
        email: problemEmail,
        alasan: problemReason,
        resolved: false,
      });
      if (!res.ok) {
        setProblemError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success('Alamat email ditandai bermasalah.');
      setProblemEmail('');
      setProblemReason('');
      setProblemOpen(false);
      router.refresh();
    });
  }

  function handleResolveProblem(email: string) {
    startTransition(async () => {
      const res = await markEmailProblem({
        email,
        alasan: 'Penanda dicabut',
        resolved: true,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Penanda email bermasalah dicabut.');
      router.refresh();
    });
  }

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Notifikasi keluar"
        description="Pantau antrean email (Resend), jatah harian, pengiriman gagal, dan catatan email pantulan. Status 'Diterima server surat' tidak menjamin bebas pantulan; periksa dashboard Resend secara mingguan."
        action={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isPending}
              onClick={handleRunQueue}
            >
              {isPending ? 'Memproses...' : 'Proses antrean'}
            </Button>
            <Link
              href="/kompres/notifikasi/baru"
              className={buttonVariants({ variant: 'primary', size: 'md' })}
            >
              <IconPlus size={16} />
              <span>Kirim pesan</span>
            </Link>
          </>
        }
      />

      {!data.smtpConfigured ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-surface border border-accent-border bg-accent-subtle px-4 py-3 text-sm text-text"
        >
          <IconAlertTriangle size={18} className="mt-0.5 shrink-0 text-accent-text" />
          <p>
            Kredensial email (<code>RESEND_API_KEY</code> dan <code>MAIL_FROM_EMAIL</code>) belum
            diisi. Notifikasi tetap tampil di kotak masuk portal pengurus, sedangkan pengiriman
            email akan gagal hingga layanan email dikonfigurasi.
          </p>
        </div>
      ) : null}

      {/* Strip kesehatan pengiriman */}
      <section
        aria-label="Ringkasan notifikasi keluar"
        className="grid grid-cols-2 gap-4 rounded-surface border border-border bg-surface-1 p-5 lg:grid-cols-4"
      >
        <div className="space-y-1">
          <p className="text-xs text-muted">Terkirim hari ini</p>
          <p className="font-display text-2xl font-extrabold text-accent-text tabular-nums">
            {data.sentToday} / {data.dailyCap}
          </p>
        </div>
        <div className="space-y-1 border-l border-border pl-4">
          <p className="text-xs text-muted">Dalam antrean</p>
          <p className="font-display text-2xl font-extrabold text-text tabular-nums">
            {data.queuedCount}
          </p>
        </div>
        <div className="space-y-1 lg:border-l lg:border-border lg:pl-4">
          <p className="text-xs text-muted">Gagal kirim</p>
          <p
            className={cn(
              'font-display text-2xl font-extrabold tabular-nums',
              data.failedCount > 0 ? 'text-danger' : 'text-text',
            )}
          >
            {data.failedCount}
          </p>
        </div>
        <div className="space-y-1 border-l border-border pl-4">
          <p className="text-xs text-muted">Email bermasalah</p>
          <p className="font-display text-2xl font-extrabold text-text tabular-nums">
            {data.problemEmails.length}
          </p>
        </div>
      </section>

      {/* Grafik kuota & status pengiriman */}
      <section
        aria-label="Grafik kesehatan pengiriman email"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <HorizontalBarChart
          title="Pemakaian kuota email harian"
          subtitle={`Batas aman harian sebesar ${data.dailyCap} email per hari`}
          maxValue={Math.max(data.dailyCap, 1)}
          valueSuffix="email"
          items={[
            {
              id: 'sent',
              label: 'Terkirim hari ini',
              meta: `dari ${data.dailyCap}`,
              value: data.sentToday,
              tone: data.sentToday >= data.dailyCap ? 'danger' : 'accent',
            },
            {
              id: 'queued',
              label: 'Menunggu antrean',
              value: data.queuedCount,
              tone: 'neutral',
            },
          ]}
        />

        <ProportionBar
          title="Proporsi status outbox"
          subtitle="Ringkasan status pengiriman email"
          valueSuffix="email"
          emptyMessage="Belum ada antrean atau riwayat pengiriman email."
          segments={[
            {
              id: 'terkirim',
              label: 'Terkirim hari ini',
              value: data.sentToday,
              tone: 'success',
            },
            {
              id: 'antre',
              label: 'Antre',
              value: data.queuedCount,
              tone: 'neutral',
            },
            {
              id: 'gagal',
              label: 'Gagal',
              value: data.failedCount,
              tone: 'danger',
            },
          ]}
        />
      </section>

      {/* Tabs underline bersih */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
        <div role="tablist" aria-label="Daftar notifikasi keluar" className="flex flex-wrap gap-5">
          {(
            [
              { id: 'antrean', label: `Antrean & riwayat (${data.recentOutbox.length})` },
              { id: 'gagal', label: `Gagal (${data.failedRows.length})` },
              { id: 'bermasalah', label: `Email bermasalah (${data.problemEmails.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'relative inline-flex min-h-10 cursor-pointer items-center pb-2.5 text-sm font-bold transition-colors duration-150',
                activeTab === tab.id ? 'text-accent-text' : 'text-muted hover:text-text',
              )}
            >
              <span>{tab.label}</span>
              {activeTab === tab.id ? (
                <span
                  className="absolute right-0 bottom-0 left-0 h-0.5 rounded-t-chip bg-accent"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          ))}
        </div>

        <div className="pb-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setProblemError(null);
              setProblemOpen(true);
            }}
          >
            Tandai email bermasalah
          </Button>
        </div>
      </div>

      {/* Tab 1: Antrean & riwayat */}
      {activeTab === 'antrean' ? (
        data.recentOutbox.length === 0 ? (
          <EmptyState message="Belum ada antrean atau riwayat pengiriman email." />
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-border border-y border-border">
              {pagedOutbox.items.map((row) => (
              <li
                key={row.id_notifikasi}
                className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'rounded-chip border px-2 py-0.5 text-xs font-bold',
                        row.status === 'terkirim'
                          ? 'border-accent-border bg-accent-subtle text-accent-text'
                          : row.status === 'gagal'
                            ? 'border-danger bg-surface-2 text-danger'
                            : 'border-border bg-surface-2 text-muted',
                      )}
                    >
                      {EMAIL_STATUS_LABELS[row.status] ?? row.status}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      Prioritas {row.prioritas}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      {formatWita(row.dikirim_pada ?? row.jadwal_kirim)} WITA
                    </span>
                  </div>
                  <p className="font-display text-sm font-bold text-text">{row.judul}</p>
                  <p className="text-xs text-muted">
                    {row.namaPenerima ? `${row.namaPenerima} — ` : 'Penerima luar — '}
                    {row.email_tujuan}
                  </p>
                  {row.pesan_error ? (
                    <p className="text-xs text-danger">{row.pesan_error}</p>
                  ) : null}
                </div>

                {row.status === 'gagal' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isPending}
                    onClick={() => handleRequeue(row.id_notifikasi)}
                  >
                    Antrekan ulang
                  </Button>
                ) : null}
              </li>
            ))}
            </ul>
            <Pagination
              page={pagedOutbox.page}
              totalPages={pagedOutbox.totalPages}
              totalItems={pagedOutbox.total}
              pageSize={10}
              itemLabel="email"
              ariaLabel="Navigasi halaman antrean email"
              onPageChange={setOutboxPage}
            />
          </div>
        )
      ) : null}

      {/* Tab 2: Gagal */}
      {activeTab === 'gagal' ? (
        data.failedRows.length === 0 ? (
          <EmptyState message="Tidak ada email yang gagal terkirim." />
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-border border-y border-border">
              {pagedFailed.items.map((row) => (
              <li
                key={row.id_notifikasi}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-display text-sm font-bold text-text">{row.judul}</p>
                  <p className="text-xs text-muted">
                    {row.namaPenerima ? `${row.namaPenerima} — ` : ''}
                    {row.email_tujuan} ({row.percobaan} percobaan)
                  </p>
                  <p className="text-xs text-danger">{row.pesan_error ?? 'Gagal dikirim.'}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {row.email_tujuan ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="md"
                      onClick={() => {
                        setProblemEmail(row.email_tujuan ?? '');
                        setProblemReason(row.pesan_error ?? 'Gagal terkirim / pantulan email');
                        setProblemOpen(true);
                      }}
                    >
                      Tandai bermasalah
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isPending}
                    onClick={() => handleRequeue(row.id_notifikasi)}
                  >
                    Antrekan ulang
                  </Button>
                </div>
              </li>
            ))}
            </ul>
            <Pagination
              page={pagedFailed.page}
              totalPages={pagedFailed.totalPages}
              totalItems={pagedFailed.total}
              pageSize={10}
              itemLabel="email gagal"
              ariaLabel="Navigasi halaman email gagal"
              onPageChange={setFailedPage}
            />
          </div>
        )
      ) : null}

      {/* Tab 3: Email bermasalah */}
      {activeTab === 'bermasalah' ? (
        data.problemEmails.length === 0 ? (
          <EmptyState
            message="Belum ada alamat email yang ditandai bermasalah."
            actionLabel="Tandai email bermasalah"
            onAction={() => setProblemOpen(true)}
          />
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-border border-y border-border">
              {pagedProblems.items.map((row) => (
              <li
                key={row.id_notifikasi}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-display text-sm font-bold text-text">{row.email}</p>
                  {row.namaAnggota ? (
                    <p className="text-xs text-muted">
                      {row.namaAnggota} ({row.id_perisai})
                    </p>
                  ) : null}
                  <p className="text-xs text-danger">{row.alasan}</p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isPending}
                  onClick={() => handleResolveProblem(row.email)}
                >
                  Cabut penanda
                </Button>
              </li>
            ))}
            </ul>
            <Pagination
              page={pagedProblems.page}
              totalPages={pagedProblems.totalPages}
              totalItems={pagedProblems.total}
              pageSize={10}
              itemLabel="alamat bermasalah"
              ariaLabel="Navigasi halaman email bermasalah"
              onPageChange={setProblemPage}
            />
          </div>
        )
      ) : null}

      {/* BottomSheet tandai email bermasalah */}
      <BottomSheet
        open={problemOpen}
        onOpenChange={setProblemOpen}
        title="Tandai email bermasalah"
        description="Disimpan sebagai catatan internal Kompres tanpa mengubah M_Anggota.email. Pengiriman email otomatis melewati alamat ini."
      >
        <form onSubmit={handleSaveProblem} className="space-y-4">
          {problemError ? (
            <Alert variant="danger" title="Gagal menyimpan penanda" onDismiss={() => setProblemError(null)}>
              {problemError}
            </Alert>
          ) : null}

          <FormField id={emailInputId} label="Alamat email bermasalah">
            <Input
              id={emailInputId}
              type="email"
              value={problemEmail}
              onChange={(e) => setProblemEmail(e.target.value)}
              placeholder="nama@email.com"
              disabled={isPending}
              required
            />
          </FormField>

          <FormField id={reasonInputId} label="Keterangan pantulan atau masalah">
            <Textarea
              id={reasonInputId}
              rows={3}
              value={problemReason}
              onChange={(e) => setProblemReason(e.target.value)}
              placeholder="Contoh: Email memantul (mailbox not found) saat cek mingguan."
              disabled={isPending}
              required
            />
          </FormField>

          <div className="flex items-center gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setProblemOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="lg" fullWidth disabled={isPending}>
              {isPending ? 'Menyimpan...' : 'Simpan penanda'}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </main>
  );
}
