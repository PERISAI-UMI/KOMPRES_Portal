'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconCalendar, IconPlus, IconUsers } from '@/components/icons';
import { Alert, Button, Input, Pagination, Select, Textarea, paginateItems } from '@/components/ui';
import {
  createMentoringSession,
  createMentoringTask,
  saveMentor,
  updateMentoringAssignment,
} from '@/features/mentoring/actions';
import type {
  MentorDirectoryItem,
  MentoringRequestItem,
} from '@/features/mentoring/queries';
import {
  MENTOR_TIPE_LABELS,
  PENDAMPINGAN_JENIS_LABELS,
  PENDAMPINGAN_STATUS_LABELS,
  TUGAS_STATUS_LABELS,
  type MentorTipe,
  type PendampinganStatus,
  type SesiMode,
} from '@/features/mentoring/schema';
import { cn } from '@/lib/cn';
import { formatWita } from '@/lib/time';

interface AdminMentoringManagerProps {
  mentors: MentorDirectoryItem[];
  requests: MentoringRequestItem[];
  members: Array<{ id_perisai: string; nama_lengkap: string }>;
}

export function AdminMentoringManager({
  mentors,
  requests,
  members,
}: AdminMentoringManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<'permintaan' | 'mentor'>('permintaan');
  const [reqPage, setReqPage] = useState(1);
  const [mentorPage, setMentorPage] = useState(1);
  const [actionAlert, setActionAlert] = useState<{
    variant: 'danger' | 'success';
    message: string;
  } | null>(null);

  // Form mentor baru (M_Mentor tanpa akun portal)
  const [namaMentor, setNamaMentor] = useState('');
  const [tipeMentor, setTipeMentor] = useState<MentorTipe>('alumni');
  const [idPerisaiMentor, setIdPerisaiMentor] = useState('');
  const [bidangKeahlian, setBidangKeahlian] = useState('');
  const [instansiGen, setInstansiGen] = useState('');
  const [emailMentor, setEmailMentor] = useState('');
  const [noWaMentor, setNoWaMentor] = useState('');
  const [catatanMentor, setCatatanMentor] = useState('');

  // State penugasan per permintaan
  const [assignDrafts, setAssignDrafts] = useState<
    Record<number, { mentorId: string; status: PendampinganStatus; catatan: string }>
  >(() =>
    Object.fromEntries(
      requests.map((r) => [
        r.id_pendampingan,
        {
          mentorId: r.id_mentor ? String(r.id_mentor) : '',
          status: r.status,
          catatan: r.catatan_kompres,
        },
      ]),
    ),
  );

  // State tambah sesi & PR
  const [todayYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [openSessionFormId, setOpenSessionFormId] = useState<number | null>(null);
  const [sesiDate, setSesiDate] = useState(todayYmd);
  const [sesiTime, setSesiTime] = useState('19:30');
  const [sesiMode, setSesiMode] = useState<SesiMode>('daring');
  const [sesiLokasi, setSesiLokasi] = useState('');
  const [sesiRingkasan, setSesiRingkasan] = useState('');

  const [openTaskSessionId, setOpenTaskSessionId] = useState<number | null>(null);
  const [taskJudul, setTaskJudul] = useState('');
  const [taskDeskripsi, setTaskDeskripsi] = useState('');
  const [taskTenggat, setTaskTenggat] = useState(todayYmd);

  const activeMentors = mentors.filter((m) => m.is_active);
  const pagedRequests = paginateItems(requests, reqPage, 10);
  const pagedMentors = paginateItems(mentors, mentorPage, 10);

  function handleAddMentor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await saveMentor({
          id_perisai: tipeMentor === 'pengurus' ? idPerisaiMentor : '',
          nama_mentor: namaMentor,
          tipe: tipeMentor,
          bidang_keahlian: bidangKeahlian,
          instansi_atau_gen: instansiGen,
          email: emailMentor,
          no_wa: noWaMentor,
          is_active: true,
          catatan: catatanMentor,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const msg = 'Mentor ditambahkan ke direktori.';
        setActionAlert({ variant: 'success', message: msg });
        toast.success(msg);
        setNamaMentor('');
        setBidangKeahlian('');
        setInstansiGen('');
        setEmailMentor('');
        setNoWaMentor('');
        setCatatanMentor('');
        router.refresh();
      } catch {
        const msg = 'Gagal menyimpan data mentor.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleToggleMentorActive(mentor: MentorDirectoryItem) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await saveMentor({
          id_mentor: mentor.id_mentor,
          id_perisai: mentor.id_perisai,
          nama_mentor: mentor.nama_mentor,
          tipe: mentor.tipe,
          bidang_keahlian: mentor.bidang_keahlian,
          instansi_atau_gen: mentor.instansi_atau_gen,
          email: mentor.email,
          no_wa: mentor.no_wa,
          is_active: !mentor.is_active,
          catatan: mentor.catatan,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        toast.success(mentor.is_active ? 'Mentor dinonaktifkan.' : 'Mentor diaktifkan kembali.');
        router.refresh();
      } catch {
        const msg = 'Gagal memperbarui status mentor.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleSaveAssignment(idPendampingan: number) {
    const draft = assignDrafts[idPendampingan];
    if (!draft) return;
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await updateMentoringAssignment({
          id_pendampingan: idPendampingan,
          id_mentor: draft.mentorId ? Number(draft.mentorId) : null,
          status: draft.status,
          catatan_kompres: draft.catatan,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const msg = 'Penugasan mentor dan status pendampingan disimpan.';
        setActionAlert({ variant: 'success', message: msg });
        toast.success(msg);
        router.refresh();
      } catch {
        const msg = 'Gagal menyimpan penugasan mentor.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleAddSession(req: MentoringRequestItem) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await createMentoringSession({
          id_pendampingan: req.id_pendampingan,
          pertemuan_ke: req.sessions.length + 1,
          tanggal_date: sesiDate,
          jam_hm: sesiTime,
          mode: sesiMode,
          lokasi_atau_tautan: sesiLokasi,
          ringkasan: sesiRingkasan,
          status: 'terjadwal',
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        toast.success('Sesi pertemuan ditambahkan.');
        setOpenSessionFormId(null);
        setSesiLokasi('');
        setSesiRingkasan('');
        router.refresh();
      } catch {
        const msg = 'Gagal menambahkan sesi pertemuan.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleAddTask(idSesiPendampingan: number) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await createMentoringTask({
          id_sesi_pendampingan: idSesiPendampingan,
          judul_tugas: taskJudul,
          deskripsi: taskDeskripsi,
          tenggat: taskTenggat,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        toast.success('PR sesi mentoring ditambahkan.');
        setOpenTaskSessionId(null);
        setTaskJudul('');
        setTaskDeskripsi('');
        router.refresh();
      } catch {
        const msg = 'Gagal menambahkan PR mentoring.';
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
          title={actionAlert.variant === 'danger' ? 'Aksi gagal' : 'Berhasil'}
          onDismiss={() => setActionAlert(null)}
        >
          {actionAlert.message}
        </Alert>
      ) : null}

      {/* Tab switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('permintaan')}
          className={cn(
            'min-h-9 rounded-chip border px-3.5 text-xs font-bold transition-colors',
            activeTab === 'permintaan'
              ? 'border-accent-border bg-accent-subtle text-accent-text'
              : 'border-border bg-surface-1 text-muted hover:text-text',
          )}
        >
          Permintaan pendampingan ({requests.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mentor')}
          className={cn(
            'min-h-9 rounded-chip border px-3.5 text-xs font-bold transition-colors',
            activeTab === 'mentor'
              ? 'border-accent-border bg-accent-subtle text-accent-text'
              : 'border-border bg-surface-1 text-muted hover:text-text',
          )}
        >
          Direktori mentor ({mentors.length})
        </button>
      </div>

      {activeTab === 'mentor' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleAddMentor}
            className="space-y-4 rounded-surface border border-border bg-surface-1 p-5 sm:p-6"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-extrabold text-text">
                Tambah mentor ke direktori
              </h2>
              <p className="text-xs text-muted">
                Mentor (alumni, pengurus, atau eksternal) tersimpan di database tanpa perlu akun
                login; pencatatan pertemuan dikelola oleh Kompres.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="space-y-1 sm:col-span-4">
                <label htmlFor="dm-tipe" className="block text-xs font-bold text-text">
                  Kategori mentor
                </label>
                <Select
                  id="dm-tipe"
                  value={tipeMentor}
                  onChange={(e) => setTipeMentor(e.target.value as MentorTipe)}
                >
                  <option value="alumni">{MENTOR_TIPE_LABELS.alumni}</option>
                  <option value="pengurus">{MENTOR_TIPE_LABELS.pengurus}</option>
                  <option value="eksternal">{MENTOR_TIPE_LABELS.eksternal}</option>
                </Select>
              </div>

              {tipeMentor === 'pengurus' ? (
                <div className="space-y-1 sm:col-span-4">
                  <label htmlFor="dm-prn" className="block text-xs font-bold text-text">
                    Pilih pengurus (opsional)
                  </label>
                  <Select
                    id="dm-prn"
                    value={idPerisaiMentor}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIdPerisaiMentor(val);
                      const found = members.find((m) => m.id_perisai === val);
                      if (found && !namaMentor) setNamaMentor(found.nama_lengkap);
                    }}
                  >
                    <option value="">Tidak ditautkan</option>
                    {members.map((m) => (
                      <option key={m.id_perisai} value={m.id_perisai}>
                        {m.nama_lengkap} ({m.id_perisai})
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}

              <div
                className={cn(
                  'space-y-1',
                  tipeMentor === 'pengurus' ? 'sm:col-span-4' : 'sm:col-span-8',
                )}
              >
                <label htmlFor="dm-nama" className="block text-xs font-bold text-text">
                  Nama lengkap mentor
                </label>
                <Input
                  id="dm-nama"
                  value={namaMentor}
                  onChange={(e) => setNamaMentor(e.target.value)}
                  placeholder="Nama mentor"
                  required
                />
              </div>

              <div className="space-y-1 sm:col-span-6">
                <label htmlFor="dm-bidang" className="block text-xs font-bold text-text">
                  Bidang keahlian
                </label>
                <Input
                  id="dm-bidang"
                  value={bidangKeahlian}
                  onChange={(e) => setBidangKeahlian(e.target.value)}
                  placeholder="Contoh: KTI/Essay, PKM, Business Plan"
                  required
                />
              </div>

              <div className="space-y-1 sm:col-span-6">
                <label htmlFor="dm-gen" className="block text-xs font-bold text-text">
                  Generasi alumni / instansi (opsional)
                </label>
                <Input
                  id="dm-gen"
                  value={instansiGen}
                  onChange={(e) => setInstansiGen(e.target.value)}
                  placeholder="Contoh: Gen 12 / Dosen FT UMI"
                />
              </div>

              <div className="space-y-1 sm:col-span-4">
                <label htmlFor="dm-wa" className="block text-xs font-bold text-text">
                  Nomor WhatsApp (opsional)
                </label>
                <Input
                  id="dm-wa"
                  value={noWaMentor}
                  onChange={(e) => setNoWaMentor(e.target.value)}
                  placeholder="08..."
                />
              </div>

              <div className="space-y-1 sm:col-span-4">
                <label htmlFor="dm-email" className="block text-xs font-bold text-text">
                  Email (opsional)
                </label>
                <Input
                  id="dm-email"
                  type="email"
                  value={emailMentor}
                  onChange={(e) => setEmailMentor(e.target.value)}
                  placeholder="nama@contoh.id"
                />
              </div>

              <div className="space-y-1 sm:col-span-4">
                <label htmlFor="dm-catatan" className="block text-xs font-bold text-text">
                  Catatan (opsional)
                </label>
                <Input
                  id="dm-catatan"
                  value={catatanMentor}
                  onChange={(e) => setCatatanMentor(e.target.value)}
                  placeholder="Preferensi jadwal"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={isPending}>
                <IconPlus size={16} />
                <span>{isPending ? 'Menyimpan...' : 'Simpan mentor'}</span>
              </Button>
            </div>
          </form>

          <div className="divide-y divide-border rounded-surface border border-border bg-surface-1">
            {pagedMentors.items.length === 0 ? (
              <div className="flex items-center gap-3 p-6 text-sm text-muted">
                <IconUsers size={18} />
                <span>Belum ada mentor tercatat di direktori.</span>
              </div>
            ) : (
              pagedMentors.items.map((mentor) => (
                <div
                  key={mentor.id_mentor}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-base font-bold text-text">
                        {mentor.nama_mentor}
                      </p>
                      <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-xs text-muted">
                        {MENTOR_TIPE_LABELS[mentor.tipe]}
                      </span>
                      {!mentor.is_active ? (
                        <span className="rounded-chip border border-danger bg-surface-2 px-2 py-0.5 text-xs font-bold text-danger">
                          Nonaktif
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted">
                      Keahlian: <span className="text-text">{mentor.bidang_keahlian}</span>
                      {mentor.instansi_atau_gen ? ` · ${mentor.instansi_atau_gen}` : ''}
                    </p>
                    {mentor.no_wa || mentor.email ? (
                      <p className="text-xs text-muted">
                        {[mentor.no_wa, mentor.email].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => handleToggleMentorActive(mentor)}
                  >
                    {mentor.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                </div>
              ))
            )}
          </div>

          <Pagination
            page={pagedMentors.page}
            totalPages={pagedMentors.totalPages}
            totalItems={pagedMentors.total}
            pageSize={10}
            itemLabel="mentor"
            ariaLabel="Navigasi halaman direktori mentor"
            onPageChange={setMentorPage}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {pagedRequests.items.length === 0 ? (
            <div className="rounded-surface border border-border bg-surface-1 p-6 text-sm text-muted">
              Belum ada permintaan pendampingan pada periode ini.
            </div>
          ) : (
            pagedRequests.items.map((req) => {
              const draft = assignDrafts[req.id_pendampingan] ?? {
                mentorId: req.id_mentor ? String(req.id_mentor) : '',
                status: req.status,
                catatan: req.catatan_kompres,
              };
              return (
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
                            Melewati H-14
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted">
                        Pengaju: <span className="font-bold text-text">{req.nama_pengaju}</span> (
                        {req.id_pengaju}) · {PENDAMPINGAN_JENIS_LABELS[req.jenis]} · Bidang{' '}
                        {req.kategori_label} · Target submit {req.target_submit}
                      </p>
                      <p className="text-sm text-text">{req.catatan_pengaju}</p>
                      {req.link_draft_karya ? (
                        <a
                          href={req.link_draft_karya}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs font-bold text-accent-text hover:underline"
                        >
                          Buka tautan draf karya
                        </a>
                      ) : null}
                    </div>

                    <span className="shrink-0 rounded-chip border border-border bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-text">
                      {PENDAMPINGAN_STATUS_LABELS[req.status]}
                    </span>
                  </div>

                  {/* Kontrol penugasan mentor */}
                  <div className="grid grid-cols-1 gap-3 rounded-control border border-border bg-bg p-3.5 sm:grid-cols-12">
                    <div className="space-y-1 sm:col-span-4">
                      <label
                        htmlFor={`assign-mentor-${req.id_pendampingan}`}
                        className="block text-xs font-bold text-muted"
                      >
                        Tugaskan mentor
                      </label>
                      <Select
                        id={`assign-mentor-${req.id_pendampingan}`}
                        value={draft.mentorId}
                        onChange={(e) =>
                          setAssignDrafts((prev) => ({
                            ...prev,
                            [req.id_pendampingan]: { ...draft, mentorId: e.target.value },
                          }))
                        }
                      >
                        <option value="">Belum ditugaskan</option>
                        {activeMentors.map((m) => (
                          <option key={m.id_mentor} value={String(m.id_mentor)}>
                            {m.nama_mentor} — {m.bidang_keahlian}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1 sm:col-span-3">
                      <label
                        htmlFor={`assign-status-${req.id_pendampingan}`}
                        className="block text-xs font-bold text-muted"
                      >
                        Status
                      </label>
                      <Select
                        id={`assign-status-${req.id_pendampingan}`}
                        value={draft.status}
                        onChange={(e) =>
                          setAssignDrafts((prev) => ({
                            ...prev,
                            [req.id_pendampingan]: {
                              ...draft,
                              status: e.target.value as PendampinganStatus,
                            },
                          }))
                        }
                      >
                        <option value="menunggu">Menunggu penugasan</option>
                        <option value="dijadwalkan">Dijadwalkan</option>
                        <option value="berjalan">Sedang berjalan</option>
                        <option value="selesai">Selesai</option>
                        <option value="ditolak">Ditolak</option>
                      </Select>
                    </div>

                    <div className="space-y-1 sm:col-span-3">
                      <label
                        htmlFor={`assign-note-${req.id_pendampingan}`}
                        className="block text-xs font-bold text-muted"
                      >
                        Catatan Kompres
                      </label>
                      <Input
                        id={`assign-note-${req.id_pendampingan}`}
                        value={draft.catatan}
                        onChange={(e) =>
                          setAssignDrafts((prev) => ({
                            ...prev,
                            [req.id_pendampingan]: { ...draft, catatan: e.target.value },
                          }))
                        }
                        placeholder="Arahan / jadwal awal"
                      />
                    </div>

                    <div className="flex items-end sm:col-span-2">
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        disabled={isPending}
                        onClick={() => handleSaveAssignment(req.id_pendampingan)}
                      >
                        Simpan
                      </Button>
                    </div>
                  </div>

                  {/* Sesi pertemuan & PR */}
                  <div className="space-y-3 border-t border-border pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-muted">
                        Sesi pertemuan ({req.sessions.length})
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setOpenSessionFormId((cur) =>
                            cur === req.id_pendampingan ? null : req.id_pendampingan,
                          )
                        }
                      >
                        <IconCalendar size={14} />
                        <span>Tambah sesi</span>
                      </Button>
                    </div>

                    {openSessionFormId === req.id_pendampingan ? (
                      <div className="grid grid-cols-1 gap-3 rounded-control border border-border bg-bg p-4 sm:grid-cols-12">
                        <div className="space-y-1 sm:col-span-3">
                          <label
                            htmlFor={`sesi-date-${req.id_pendampingan}`}
                            className="block text-xs font-bold text-text"
                          >
                            Tanggal
                          </label>
                          <Input
                            id={`sesi-date-${req.id_pendampingan}`}
                            type="date"
                            value={sesiDate}
                            onChange={(e) => setSesiDate(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <label
                            htmlFor={`sesi-time-${req.id_pendampingan}`}
                            className="block text-xs font-bold text-text"
                          >
                            Jam WITA
                          </label>
                          <Input
                            id={`sesi-time-${req.id_pendampingan}`}
                            type="time"
                            value={sesiTime}
                            onChange={(e) => setSesiTime(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-3">
                          <label
                            htmlFor={`sesi-mode-${req.id_pendampingan}`}
                            className="block text-xs font-bold text-text"
                          >
                            Mode
                          </label>
                          <Select
                            id={`sesi-mode-${req.id_pendampingan}`}
                            value={sesiMode}
                            onChange={(e) => setSesiMode(e.target.value as SesiMode)}
                          >
                            <option value="daring">Daring</option>
                            <option value="luring">Luring</option>
                          </Select>
                        </div>
                        <div className="space-y-1 sm:col-span-4">
                          <label
                            htmlFor={`sesi-lokasi-${req.id_pendampingan}`}
                            className="block text-xs font-bold text-text"
                          >
                            Lokasi / tautan
                          </label>
                          <Input
                            id={`sesi-lokasi-${req.id_pendampingan}`}
                            value={sesiLokasi}
                            onChange={(e) => setSesiLokasi(e.target.value)}
                            placeholder="Zoom / Sekretariat PERISAI"
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-10">
                          <label
                            htmlFor={`sesi-ringkasan-${req.id_pendampingan}`}
                            className="block text-xs font-bold text-text"
                          >
                            Ringkasan pertemuan (opsional)
                          </label>
                          <Textarea
                            id={`sesi-ringkasan-${req.id_pendampingan}`}
                            rows={2}
                            value={sesiRingkasan}
                            onChange={(e) => setSesiRingkasan(e.target.value)}
                            placeholder="Poin evaluasi mentor dan target revisi"
                          />
                        </div>
                        <div className="flex items-end sm:col-span-2">
                          <Button
                            type="button"
                            size="sm"
                            className="w-full"
                            disabled={isPending}
                            onClick={() => handleAddSession(req)}
                          >
                            Simpan sesi
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {req.sessions.map((sesi) => (
                      <div
                        key={sesi.id_sesi_pendampingan}
                        className="space-y-2.5 rounded-control border border-border bg-bg p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-text">
                            Pertemuan {sesi.pertemuan_ke} — {formatWita(sesi.tanggal_waktu)} (
                            {sesi.mode})
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setOpenTaskSessionId((cur) =>
                                cur === sesi.id_sesi_pendampingan
                                  ? null
                                  : sesi.id_sesi_pendampingan,
                              )
                            }
                          >
                            <IconPlus size={14} />
                            <span>Tambah PR</span>
                          </Button>
                        </div>

                        {sesi.ringkasan ? (
                          <p className="text-xs text-muted">{sesi.ringkasan}</p>
                        ) : null}

                        {openTaskSessionId === sesi.id_sesi_pendampingan ? (
                          <div className="grid grid-cols-1 gap-2.5 rounded-control border border-border bg-surface-1 p-3 sm:grid-cols-12">
                            <div className="sm:col-span-5">
                              <Input
                                aria-label="Judul PR"
                                value={taskJudul}
                                onChange={(e) => setTaskJudul(e.target.value)}
                                placeholder="Judul PR / revisi"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <Input
                                aria-label="Deskripsi PR"
                                value={taskDeskripsi}
                                onChange={(e) => setTaskDeskripsi(e.target.value)}
                                placeholder="Keterangan singkat (opsional)"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <Input
                                aria-label="Tenggat PR"
                                type="date"
                                value={taskTenggat}
                                onChange={(e) => setTaskTenggat(e.target.value)}
                              />
                            </div>
                            <div className="flex justify-end sm:col-span-12">
                              <Button
                                type="button"
                                size="sm"
                                disabled={isPending}
                                onClick={() => handleAddTask(sesi.id_sesi_pendampingan)}
                              >
                                Simpan PR
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        {sesi.tasks.length > 0 ? (
                          <ul className="space-y-1.5 border-t border-border pt-2">
                            {sesi.tasks.map((task) => (
                              <li
                                key={task.id_tugas}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-text">
                                  <span className="font-bold">{task.judul_tugas}</span> (tenggat{' '}
                                  {task.tenggat})
                                  {task.link_hasil ? (
                                    <>
                                      {' '}
                                      —{' '}
                                      <a
                                        href={task.link_hasil}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="font-bold text-accent-text hover:underline"
                                      >
                                        Lihat hasil
                                      </a>
                                    </>
                                  ) : null}
                                </span>
                                <span className="rounded-chip border border-border bg-surface-1 px-2 py-0.5 font-bold text-muted">
                                  {TUGAS_STATUS_LABELS[task.status]}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })
          )}

          <Pagination
            page={pagedRequests.page}
            totalPages={pagedRequests.totalPages}
            totalItems={pagedRequests.total}
            pageSize={10}
            itemLabel="permintaan pendampingan"
            ariaLabel="Navigasi halaman permintaan pendampingan"
            onPageChange={setReqPage}
          />
        </div>
      )}
    </div>
  );
}
