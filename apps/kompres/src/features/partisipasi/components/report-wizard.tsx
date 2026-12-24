'use client';

import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconAlertTriangle, IconSearch } from '@/components/icons';
import {
  BottomSheet,
  Button,
  FileUploader,
  FormField,
  Input,
  PageHeader,
  Select,
  StepWizard,
  type UploadedMediaItem,
} from '@/components/ui';
import { COMPETITION_SCALES, type CompetitionScale } from '@/features/kompetisi/schema';
import { cn } from '@/lib/cn';
import { formatIsoDateId } from '@/lib/time';
import { checkTeamDuplicateOnCompetition, createParticipation } from '../actions';
import type {
  ReporterAutofillProfile,
  SelectableMember,
  SelectableOpportunity,
} from '../queries';
import {
  ACTIVITY_TYPES,
  ACTIVITY_TYPE_LABELS,
  EVIDENCE_FILE_LABELS,
  EXECUTION_MODES,
  EXECUTION_MODE_LABELS,
  FILE_LIMIT_BY_KIND,
  PARTICIPATION_STAGES,
  STAGE_LABELS,
  STAGE_SHORT_LABELS,
  WINNER_CODES,
  WINNER_CODE_LABELS,
  getStageFileRequirements,
  validateStageFiles,
  type ActivityType,
  type EvidenceFileKind,
  type ExecutionMode,
  type ParticipationStage,
  type TeamMemberInput,
  type WinnerCode,
} from '../schema';
import { MemberCombobox } from './member-combobox';

const DRAFT_KEY = 'kompres:draft:lapor-baru:v1';

function subscribeLocalDraft(callback: () => void) {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getLocalDraftSnapshot(): string | null {
  try {
    return window.localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

function getServerDraftSnapshot(): string | null {
  return null;
}

interface WizardDraft {
  id_kompetisi: number | null;
  judul_kompetisi: string;
  penyelenggara: string;
  id_kategori: string;
  kategori_lain: string;
  tingkat: CompetitionScale;
  judul_karya: string;
  jenis_kegiatan: ActivityType;
  mode_pelaksanaan: string;
  luar_kota: boolean;
  jenis_peserta: 'individu' | 'tim';
  anggota: TeamMemberInput[];
  tahap: ParticipationStage;
  tanggal: string;
  kode_peringkat: string;
  label_peringkat: string;
  filesByKind: Partial<Record<EvidenceFileKind, UploadedMediaItem[]>>;
}

interface ReportWizardProps {
  profile: ReporterAutofillProfile;
  categories: Array<{ id_kategori: number; nama_kategori: string }>;
  opportunities: SelectableOpportunity[];
  members: SelectableMember[];
  todayWita: string;
  prefillOpportunity?: SelectableOpportunity | null;
}

const STEP_META = [
  { title: 'Pilih lomba', desc: 'Pilih dari peluang yang tersedia atau isi data lomba secara manual.' },
  { title: 'Peserta', desc: 'Tentukan apakah Anda mengikuti lomba secara individu atau tim.' },
  { title: 'Tahap yang dilaporkan', desc: 'Anda boleh mulai melapor dari tahap mana pun.' },
  { title: 'Unggah bukti', desc: 'Semua berkas bukti disimpan privat dan hanya diakses tim dan verifikator Kompres.' },
  { title: 'Tinjau dan kirim', desc: 'Periksa kembali semua data sebelum dikirim untuk verifikasi Kompres.' },
] as const;

function buildInitialDraft(
  todayWita: string,
  categories: Array<{ id_kategori: number; nama_kategori: string }>,
  prefill?: SelectableOpportunity | null,
): WizardDraft {
  if (prefill) {
    const validScale = (COMPETITION_SCALES as readonly string[]).includes(prefill.tingkat)
      ? (prefill.tingkat as CompetitionScale)
      : 'Nasional';
    return {
      id_kompetisi: prefill.id_kompetisi,
      judul_kompetisi: prefill.nama_kompetisi,
      penyelenggara: prefill.penyelenggara,
      id_kategori: prefill.id_kategori ? String(prefill.id_kategori) : 'LAINNYA',
      kategori_lain: prefill.id_kategori ? '' : prefill.kategori,
      tingkat: validScale,
      judul_karya: '',
      jenis_kegiatan: 'lomba',
      mode_pelaksanaan: '',
      luar_kota: false,
      jenis_peserta: prefill.jenis_peserta === 'tim' ? 'tim' : 'individu',
      anggota: [],
      tahap: 'submit',
      tanggal: todayWita,
      kode_peringkat: '',
      label_peringkat: '',
      filesByKind: {},
    };
  }

  return {
    id_kompetisi: null,
    judul_kompetisi: '',
    penyelenggara: '',
    id_kategori: String(categories[0]?.id_kategori ?? ''),
    kategori_lain: '',
    tingkat: 'Nasional',
    judul_karya: '',
    jenis_kegiatan: 'lomba',
    mode_pelaksanaan: '',
    luar_kota: false,
    jenis_peserta: 'individu',
    anggota: [],
    tahap: 'submit',
    tanggal: todayWita,
    kode_peringkat: '',
    label_peringkat: '',
    filesByKind: {},
  };
}

export function ReportWizard({
  profile,
  categories,
  opportunities,
  members,
  todayWita,
  prefillOpportunity,
}: ReportWizardProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const [step, setStep] = useState(1);
  const [draft, setDraftState] = useState<WizardDraft>(() =>
    buildInitialDraft(todayWita, categories, prefillOpportunity),
  );
  const [stepError, setStepError] = useState<string | null>(null);
  const [uploadingByKind, setUploadingByKind] = useState<Record<string, boolean>>({});
  const uploadingCount = Object.values(uploadingByKind).filter(Boolean).length;
  const [oppSheetOpen, setOppSheetOpen] = useState(false);
  const [oppSearch, setOppSearch] = useState('');
  const [duplicateConflicts, setDuplicateConflicts] = useState<
    Array<{ nama: string; judul: string }>
  >([]);
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);

  const judulId = useId();
  const penyelenggaraId = useId();
  const kategoriId = useId();
  const kategoriLainId = useId();
  const tingkatId = useId();
  const karyaId = useId();
  const kegiatanId = useId();
  const modeId = useId();
  const luarKotaId = useId();
  const tanggalId = useId();
  const kodePeringkatId = useId();
  const labelPeringkatId = useId();
  const oppSearchId = useId();
  const dupConfirmId = useId();

  const savedDraftRaw = useSyncExternalStore(
    subscribeLocalDraft,
    getLocalDraftSnapshot,
    getServerDraftSnapshot,
  );
  const [draftHandled, setDraftHandled] = useState(Boolean(prefillOpportunity));
  const [hasEdited, setHasEdited] = useState(false);

  const showRestoreBanner = !draftHandled && !hasEdited && Boolean(savedDraftRaw);

  // Simpan draft otomatis (di-debounce 400ms agar ketikan tidak tersendat)
  useEffect(() => {
    if (!hasEdited) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        // Abaikan kuota penyimpanan penuh
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draft, hasEdited]);

  function setDraft(updater: (prev: WizardDraft) => WizardDraft) {
    setHasEdited(true);
    setDraftHandled(true);
    setDraftState(updater);
  }

  function handleRestoreDraft() {
    if (!savedDraftRaw) return;
    try {
      const parsed = JSON.parse(savedDraftRaw) as Partial<WizardDraft>;
      if (parsed && typeof parsed === 'object') {
        setDraftState((prev) => ({ ...prev, ...parsed }));
        setHasEdited(true);
        toast.success('Draf laporan dipulihkan.');
      }
    } catch {
      toast.error('Draf tersimpan tidak dapat dibaca.');
    }
    setDraftHandled(true);
  }

  function handleDiscardDraft() {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Abaikan
    }
    setDraftHandled(true);
  }

  const filteredOpps = useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    if (!q) return opportunities;
    return opportunities.filter(
      (o) =>
        o.nama_kompetisi.toLowerCase().includes(q) ||
        o.penyelenggara.toLowerCase().includes(q) ||
        o.kategori.toLowerCase().includes(q),
    );
  }, [opportunities, oppSearch]);

  const selectedOpp = useMemo(
    () => opportunities.find((o) => o.id_kompetisi === draft.id_kompetisi) ?? null,
    [opportunities, draft.id_kompetisi],
  );

  const fileReqs = useMemo(
    () => getStageFileRequirements(draft.tahap, Boolean(draft.id_kompetisi)),
    [draft.tahap, draft.id_kompetisi],
  );

  const flattenedFiles = useMemo(() => {
    const allowed = new Set<EvidenceFileKind>([...fileReqs.required, ...fileReqs.optional]);
    const list: Array<{ id_media: string; jenis_berkas: EvidenceFileKind }> = [];
    for (const kind of allowed) {
      const items = draft.filesByKind[kind] ?? [];
      for (const item of items) {
        list.push({ id_media: item.id_media, jenis_berkas: kind });
      }
    }
    return list;
  }, [draft.filesByKind, fileReqs]);

  function selectOpportunity(opp: SelectableOpportunity | null) {
    setDuplicateConflicts([]);
    setDuplicateConfirmed(false);
    if (!opp) {
      setDraft((prev) => ({ ...prev, id_kompetisi: null }));
      setOppSheetOpen(false);
      return;
    }

    const validScale = (COMPETITION_SCALES as readonly string[]).includes(opp.tingkat)
      ? (opp.tingkat as CompetitionScale)
      : 'Nasional';

    setDraft((prev) => ({
      ...prev,
      id_kompetisi: opp.id_kompetisi,
      judul_kompetisi: opp.nama_kompetisi,
      penyelenggara: opp.penyelenggara,
      id_kategori: opp.id_kategori ? String(opp.id_kategori) : 'LAINNYA',
      kategori_lain: opp.id_kategori ? '' : opp.kategori,
      tingkat: validScale,
      jenis_peserta:
        opp.jenis_peserta === 'tim' || opp.jenis_peserta === 'individu'
          ? opp.jenis_peserta
          : prev.jenis_peserta,
    }));
    setOppSheetOpen(false);
  }

  function validateCurrentStep(): string | null {
    if (step === 1) {
      if (!draft.id_kompetisi && draft.judul_kompetisi.trim().length < 3) {
        return 'Tuliskan judul kompetisi minimal 3 karakter atau pilih dari daftar peluang.';
      }
      if (!draft.id_kompetisi) {
        if (draft.id_kategori === 'LAINNYA' && draft.kategori_lain.trim().length < 2) {
          return 'Tuliskan nama kategori lainnya minimal 2 karakter.';
        }
        if (!draft.id_kategori) {
          return 'Pilih kategori lomba terlebih dahulu.';
        }
      }
      return null;
    }

    if (step === 2) {
      if (draft.jenis_peserta === 'tim' && draft.anggota.length === 0) {
        return 'Tambahkan minimal satu rekan tim untuk lomba beregu.';
      }
      return null;
    }

    if (step === 3) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.tanggal)) {
        return 'Pilih tanggal tahap yang valid.';
      }
      if (draft.tahap === 'pemenang') {
        if (!draft.kode_peringkat) {
          return 'Pilih kategori peringkat untuk tahap pemenang.';
        }
        if (draft.label_peringkat.trim().length < 2) {
          return 'Tuliskan label peringkat (mis. Juara 1 atau Best Paper).';
        }
      }
      return null;
    }

    if (step === 4) {
      if (uploadingCount > 0) {
        return 'Tunggu hingga semua berkas selesai diunggah.';
      }
      const check = validateStageFiles({
        tahap: draft.tahap,
        hasKompetisi: Boolean(draft.id_kompetisi),
        files: flattenedFiles,
      });
      return check.ok ? null : check.error;
    }

    if (step === 5) {
      if (duplicateConflicts.length > 0 && !duplicateConfirmed) {
        return 'Centang konfirmasi terlebih dahulu jika Anda tetap ingin mengirim laporan ini.';
      }
    }

    return null;
  }

  async function handleNext() {
    setStepError(null);
    const err = validateCurrentStep();
    if (err) {
      setStepError(err);
      return;
    }

    // Jalankan duplicate guard non-blokir saat pindah dari langkah Peserta (2 → 3)
    if (step === 2 && draft.id_kompetisi) {
      const memberPrns =
        draft.jenis_peserta === 'tim'
          ? draft.anggota
              .map((a) => a.id_perisai)
              .filter((v): v is string => v !== null)
          : [];
      const dupRes = await checkTeamDuplicateOnCompetition(draft.id_kompetisi, memberPrns);
      if (dupRes.ok && dupRes.data.conflicts.length > 0) {
        setDuplicateConflicts(dupRes.data.conflicts);
        setDuplicateConfirmed(false);
      } else {
        setDuplicateConflicts([]);
        setDuplicateConfirmed(true);
      }
    }

    if (step < 5) {
      setStep((s) => s + 1);
      window.scrollTo({ top: 0 });
    }
  }

  function handleBack() {
    setStepError(null);
    if (step > 1) {
      setStep((s) => s - 1);
      window.scrollTo({ top: 0 });
    }
  }

  async function handleSubmit() {
    setStepError(null);
    const err = validateCurrentStep();
    if (err) {
      setStepError(err);
      return;
    }

    const parsedKategoriId =
      draft.id_kategori && draft.id_kategori !== 'LAINNYA'
        ? Number.parseInt(draft.id_kategori, 10) || null
        : null;

    setIsPending(true);
    try {
      const res = await createParticipation({
        id_kompetisi: draft.id_kompetisi,
        judul_kompetisi: draft.judul_kompetisi,
        penyelenggara: draft.penyelenggara || null,
        id_kategori: parsedKategoriId,
        kategori_lain: parsedKategoriId ? null : draft.kategori_lain || null,
        tingkat: draft.tingkat,
        judul_karya: draft.judul_karya || null,
        jenis_kegiatan: draft.jenis_kegiatan,
        mode_pelaksanaan: draft.mode_pelaksanaan
          ? (draft.mode_pelaksanaan as ExecutionMode)
          : null,
        luar_kota: draft.luar_kota,
        jenis_peserta: draft.jenis_peserta,
        anggota: draft.jenis_peserta === 'tim' ? draft.anggota : [],
        tahap: draft.tahap,
        tanggal: draft.tanggal,
        kode_peringkat:
          draft.tahap === 'pemenang' ? (draft.kode_peringkat as WinnerCode) : null,
        label_peringkat: draft.tahap === 'pemenang' ? draft.label_peringkat : null,
        berkas: flattenedFiles,
      });

      if (!res.ok) {
        setStepError(res.error);
        return;
      }

      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Abaikan
      }

      toast.success('Laporan terkirim. Kompres akan memverifikasinya.');
      router.push(`/lomba-saya/${res.data.id_partisipasi}`);
    } finally {
      setIsPending(false);
    }
  }

  const currentMeta = STEP_META[step - 1] ?? STEP_META[0];
  const kategoriDisplayName =
    draft.id_kategori === 'LAINNYA'
      ? draft.kategori_lain || 'Lainnya'
      : categories.find((c) => String(c.id_kategori) === draft.id_kategori)?.nama_kategori ??
        selectedOpp?.kategori ??
        '-';

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Lapor lomba"
        description="Isian otomatis disimpan di perangkat sampai laporan terkirim."
        backHref="/lomba-saya"
        backLabel="Lomba saya"
      />

      <div className="max-w-2xl space-y-6">
        {/* Autofill identitas pelapor */}
        <section
          aria-label="Identitas pelapor otomatis"
          className="rounded-surface border border-border bg-surface-1 px-4 py-3 text-xs text-muted"
        >
          <p className="font-bold text-text">
            {profile.nama_lengkap} ({profile.id_perisai})
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {profile.departemen ? (
              <span>
                {profile.jabatan ? `${profile.jabatan} ` : ''}
                {profile.departemen}
              </span>
            ) : null}
            {profile.prodi ? (
              <span>
                {profile.prodi}
                {profile.fakultas ? `, ${profile.fakultas}` : ''}
              </span>
            ) : null}
            {profile.periodeAktif ? <span>Periode {profile.periodeAktif}</span> : null}
          </div>
        </section>

        {showRestoreBanner ? (
          <section
            aria-label="Draf tersimpan"
            className="flex flex-col gap-3 rounded-surface border border-accent-border bg-accent-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-text">
              Ada draf laporan lomba yang belum terkirim di perangkat ini.
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button type="button" variant="primary" size="sm" onClick={handleRestoreDraft}>
                Pulihkan draf
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleDiscardDraft}>
                Mulai baru
              </Button>
            </div>
          </section>
        ) : null}

        <StepWizard
          currentStep={step}
          totalSteps={5}
          stepTitle={currentMeta.title}
          stepDescription={currentMeta.desc}
          onBack={handleBack}
          nextLabel={
            step === 5
              ? isPending
                ? 'Mengirim laporan...'
                : 'Kirim laporan'
              : uploadingCount > 0
                ? 'Menunggu unggahan...'
                : 'Lanjut'
          }
          onNext={step === 5 ? () => void handleSubmit() : () => void handleNext()}
          nextDisabled={isPending || uploadingCount > 0}
        >
          {stepError ? (
            <div
              role="alert"
              className="rounded-control border border-danger bg-surface-2 px-4 py-3 text-sm text-danger"
            >
              {stepError}
            </div>
          ) : null}

          {/* LANGKAH 1: PILIH LOMBA */}
          {step === 1 ? (
            <div className="space-y-5">
              <div className="rounded-surface border border-border bg-surface-1 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-text">Asal info lomba</p>
                    <p className="text-xs text-muted">
                      {selectedOpp
                        ? `Menggunakan info dari daftar Peluang: ${selectedOpp.nama_kompetisi}`
                        : 'Lomba dari luar daftar Peluang (isi sendiri).'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setOppSheetOpen(true)}
                    >
                      {selectedOpp ? 'Ganti peluang' : 'Pilih dari peluang'}
                    </Button>
                    {selectedOpp ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => selectOpportunity(null)}
                      >
                        Isi manual
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>

              <FormField id={judulId} label="Judul kompetisi">
                <Input
                  id={judulId}
                  value={draft.judul_kompetisi}
                  onChange={(e) => setDraft((p) => ({ ...p, judul_kompetisi: e.target.value }))}
                  placeholder="Contoh: LKTIN Nasional Universitas Indonesia 2027"
                  disabled={Boolean(selectedOpp)}
                  required
                />
              </FormField>

              <FormField id={penyelenggaraId} label="Penyelenggara" optional>
                <Input
                  id={penyelenggaraId}
                  value={draft.penyelenggara}
                  onChange={(e) => setDraft((p) => ({ ...p, penyelenggara: e.target.value }))}
                  placeholder="Contoh: BEM Fakultas Teknik UI"
                  disabled={Boolean(selectedOpp)}
                />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField id={kategoriId} label="Kategori lomba">
                  <Select
                    id={kategoriId}
                    value={draft.id_kategori}
                    onChange={(e) => setDraft((p) => ({ ...p, id_kategori: e.target.value }))}
                    disabled={Boolean(selectedOpp && selectedOpp.id_kategori)}
                  >
                    <option value="">Pilih kategori</option>
                    {categories.map((cat) => (
                      <option key={cat.id_kategori} value={String(cat.id_kategori)}>
                        {cat.nama_kategori}
                      </option>
                    ))}
                    <option value="LAINNYA">Lainnya (ketik manual)</option>
                  </Select>
                </FormField>

                <FormField id={tingkatId} label="Tingkat lomba">
                  <Select
                    id={tingkatId}
                    value={draft.tingkat}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, tingkat: e.target.value as CompetitionScale }))
                    }
                    disabled={Boolean(selectedOpp)}
                  >
                    {COMPETITION_SCALES.map((scale) => (
                      <option key={scale} value={scale}>
                        {scale}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>

              {draft.id_kategori === 'LAINNYA' ? (
                <FormField id={kategoriLainId} label="Nama kategori lainnya">
                  <Input
                    id={kategoriLainId}
                    value={draft.kategori_lain}
                    onChange={(e) => setDraft((p) => ({ ...p, kategori_lain: e.target.value }))}
                    placeholder="Contoh: UI/UX Design atau Pemrograman"
                    required
                  />
                </FormField>
              ) : null}

              <FormField id={karyaId} label="Judul karya atau tema" optional>
                <Input
                  id={karyaId}
                  value={draft.judul_karya}
                  onChange={(e) => setDraft((p) => ({ ...p, judul_karya: e.target.value }))}
                  placeholder="Tuliskan judul karya jika sudah ada"
                />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField id={kegiatanId} label="Jenis kegiatan">
                  <Select
                    id={kegiatanId}
                    value={draft.jenis_kegiatan}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, jenis_kegiatan: e.target.value as ActivityType }))
                    }
                  >
                    {ACTIVITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {ACTIVITY_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField id={modeId} label="Mode pelaksanaan" optional>
                  <Select
                    id={modeId}
                    value={draft.mode_pelaksanaan}
                    onChange={(e) => setDraft((p) => ({ ...p, mode_pelaksanaan: e.target.value }))}
                  >
                    <option value="">Belum ditentukan</option>
                    {EXECUTION_MODES.map((m) => (
                      <option key={m} value={m}>
                        {EXECUTION_MODE_LABELS[m]}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>

              <div className="flex min-h-11 items-start gap-3 rounded-control border border-border bg-surface-1 p-3">
                <input
                  id={luarKotaId}
                  type="checkbox"
                  checked={draft.luar_kota}
                  onChange={(e) => setDraft((p) => ({ ...p, luar_kota: e.target.checked }))}
                  className="mt-1 h-5 w-5 accent-accent"
                />
                <div className="space-y-0.5">
                  <label htmlFor={luarKotaId} className="block cursor-pointer text-sm font-bold text-text">
                    Dilaksanakan di luar kota
                  </label>
                  <p className="text-xs text-muted">
                    Tandai jika tim berangkat ke luar kota (kewajiban dokumentasi sesuai SOP Kompres).
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* LANGKAH 2: PESERTA */}
          {step === 2 ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Jenis peserta">
                {(['individu', 'tim'] as const).map((type) => {
                  const active = draft.jenis_peserta === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDraft((p) => ({ ...p, jenis_peserta: type }))}
                      className={cn(
                        'min-h-14 rounded-control border px-4 py-3 text-left transition-colors duration-150',
                        active
                          ? 'border-accent-border bg-accent-subtle text-text'
                          : 'border-border bg-surface-1 text-muted hover:border-border-strong hover:text-text',
                      )}
                    >
                      <span className="block font-display text-base font-bold text-text">
                        {type === 'individu' ? 'Individu' : 'Tim'}
                      </span>
                      <span className="block text-xs text-muted">
                        {type === 'individu'
                          ? 'Diikuti sendiri oleh pelapor'
                          : 'Pelapor sebagai Ketua Tim (+10 bonus)'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-control border border-border bg-surface-1 px-4 py-3">
                <p className="text-xs text-muted">Ketua Tim (pelapor)</p>
                <p className="text-sm font-bold text-text">
                  {profile.nama_lengkap} ({profile.id_perisai})
                </p>
              </div>

              {draft.jenis_peserta === 'tim' ? (
                <MemberCombobox
                  members={members}
                  selected={draft.anggota}
                  onChange={(next) => setDraft((p) => ({ ...p, anggota: next }))}
                />
              ) : null}
            </div>
          ) : null}

          {/* LANGKAH 3: TAHAP */}
          {step === 3 ? (
            <div className="space-y-5">
              {duplicateConflicts.length > 0 ? (
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-surface border border-accent-border bg-accent-subtle p-4 text-sm text-text"
                >
                  <IconAlertTriangle size={18} className="mt-0.5 shrink-0 text-accent-text" />
                  <div className="space-y-1">
                    <p className="font-bold">Peringatan potensi laporan ganda</p>
                    <p className="text-xs text-muted">
                      Anggota berikut sudah tercatat pada lomba yang sama:{' '}
                      {duplicateConflicts.map((c) => c.nama).join(', ')}. Jika ini memang tim atau
                      karya yang berbeda, Anda tetap dapat melanjutkan.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2" role="radiogroup" aria-label="Pilih tahap yang dilaporkan">
                {PARTICIPATION_STAGES.map((stageKey) => {
                  const active = draft.tahap === stageKey;
                  return (
                    <button
                      key={stageKey}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDraft((p) => ({ ...p, tahap: stageKey }))}
                      className={cn(
                        'flex min-h-14 w-full flex-col items-start justify-center rounded-control border px-4 py-3 text-left transition-colors duration-150',
                        active
                          ? 'border-accent-border bg-accent-subtle text-text'
                          : 'border-border bg-surface-1 text-muted hover:border-border-strong hover:text-text',
                      )}
                    >
                      <span className="font-display text-base font-bold text-text">
                        {STAGE_SHORT_LABELS[stageKey]}
                      </span>
                      <span className="text-xs text-muted">{STAGE_LABELS[stageKey]}</span>
                    </button>
                  );
                })}
              </div>

              <FormField
                id={tanggalId}
                label={
                  draft.tahap === 'submit'
                    ? 'Tanggal submit karya'
                    : 'Tanggal pengumuman'
                }
              >
                <Input
                  id={tanggalId}
                  type="date"
                  value={draft.tanggal}
                  onChange={(e) => setDraft((p) => ({ ...p, tanggal: e.target.value }))}
                  required
                />
              </FormField>

              {draft.tahap === 'pemenang' ? (
                <div className="space-y-4 rounded-surface border border-border bg-surface-1 p-4">
                  <FormField id={kodePeringkatId} label="Kategori peringkat">
                    <Select
                      id={kodePeringkatId}
                      value={draft.kode_peringkat}
                      onChange={(e) => {
                        const val = e.target.value as WinnerCode | '';
                        setDraft((p) => ({
                          ...p,
                          kode_peringkat: val,
                          label_peringkat:
                            p.label_peringkat ||
                            (val && val !== 'penghargaan_khusus'
                              ? WINNER_CODE_LABELS[val]
                              : ''),
                        }));
                      }}
                      required
                    >
                      <option value="">Pilih peringkat</option>
                      {WINNER_CODES.map((code) => (
                        <option key={code} value={code}>
                          {WINNER_CODE_LABELS[code]}
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField
                    id={labelPeringkatId}
                    label="Label peringkat tampilan"
                    hint="Contoh: Juara 1, Medali Emas, Best Paper, atau Juara Harapan 2."
                  >
                    <Input
                      id={labelPeringkatId}
                      value={draft.label_peringkat}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, label_peringkat: e.target.value }))
                      }
                      placeholder="Juara 1"
                      required
                    />
                  </FormField>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* LANGKAH 4: BUKTI */}
          {step === 4 ? (
            <div className="space-y-6">
              {[...fileReqs.required, ...fileReqs.optional].map((kind) => {
                const isRequired = fileReqs.required.includes(kind);
                return (
                  <div
                    key={kind}
                    className="rounded-surface border border-border bg-surface-1 p-4"
                  >
                    <FileUploader
                      label={EVIDENCE_FILE_LABELS[kind]}
                      hint={
                        kind === 'dokumentasi'
                          ? 'Unggah 1 sampai 5 foto dokumentasi (maks 10 MB per berkas).'
                          : 'Gambar (JPG, PNG, WebP) atau PDF, maksimal 10 MB.'
                      }
                      value={draft.filesByKind[kind] ?? []}
                      onChange={(next) =>
                        setDraft((p) => ({
                          ...p,
                          filesByKind: { ...p.filesByKind, [kind]: next },
                        }))
                      }
                      onUploadingChange={(busy) =>
                        setUploadingByKind((prev) =>
                          prev[kind] === busy ? prev : { ...prev, [kind]: busy },
                        )
                      }
                      maxFiles={FILE_LIMIT_BY_KIND[kind]}
                      visibility="privat"
                      imagesOnly={kind === 'dokumentasi'}
                      required={isRequired}
                    />
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* LANGKAH 5: TINJAU DAN KIRIM */}
          {step === 5 ? (
            <div className="space-y-5">
              <dl className="divide-y divide-border rounded-surface border border-border bg-surface-1 px-4">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-muted">Kompetisi</dt>
                  <dd className="text-sm font-bold text-text">{draft.judul_kompetisi}</dd>
                </div>
                {draft.penyelenggara ? (
                  <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                    <dt className="text-xs text-muted">Penyelenggara</dt>
                    <dd className="text-sm text-text">{draft.penyelenggara}</dd>
                  </div>
                ) : null}
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-muted">Kategori & tingkat</dt>
                  <dd className="text-sm text-text">
                    {kategoriDisplayName}, {draft.tingkat}
                  </dd>
                </div>
                {draft.judul_karya ? (
                  <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                    <dt className="text-xs text-muted">Judul karya</dt>
                    <dd className="text-sm text-text">{draft.judul_karya}</dd>
                  </div>
                ) : null}
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-muted">Peserta</dt>
                  <dd className="text-sm text-text">
                    {draft.jenis_peserta === 'individu'
                      ? `Individu (${profile.nama_lengkap})`
                      : `Tim (${1 + draft.anggota.length} orang)`}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-muted">Tahap & tanggal</dt>
                  <dd className="text-sm font-bold text-text">
                    {STAGE_SHORT_LABELS[draft.tahap]} ({formatIsoDateId(draft.tanggal)})
                    {draft.tahap === 'pemenang' && draft.label_peringkat
                      ? ` — ${draft.label_peringkat}`
                      : ''}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-muted">Berkas bukti</dt>
                  <dd className="text-sm text-text tabular-nums">
                    {flattenedFiles.length} berkas terunggah
                  </dd>
                </div>
              </dl>

              {duplicateConflicts.length > 0 ? (
                <div className="space-y-3 rounded-surface border border-accent-border bg-accent-subtle p-4">
                  <p className="text-sm font-bold text-text">
                    Konfirmasi potensi laporan ganda
                  </p>
                  <p className="text-xs text-muted">
                    Anggota {duplicateConflicts.map((c) => c.nama).join(', ')} sudah terdaftar di
                    peluang ini sebelumnya.
                  </p>
                  <div className="flex items-start gap-3">
                    <input
                      id={dupConfirmId}
                      type="checkbox"
                      checked={duplicateConfirmed}
                      onChange={(e) => setDuplicateConfirmed(e.target.checked)}
                      className="mt-0.5 h-5 w-5 accent-accent"
                    />
                    <label htmlFor={dupConfirmId} className="cursor-pointer text-sm text-text">
                      Saya pastikan ini tim atau karya yang berbeda dan tetap kirim laporan.
                    </label>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </StepWizard>
      </div>

      {/* BottomSheet pemilih peluang */}
      <BottomSheet
        open={oppSheetOpen}
        onOpenChange={setOppSheetOpen}
        title="Pilih peluang lomba"
        description="Memilih peluang akan mengisi judul, penyelenggara, kategori, dan tingkat secara otomatis."
      >
        <div className="space-y-4">
          <div className="relative">
            <label htmlFor={oppSearchId} className="sr-only">
              Cari peluang lomba
            </label>
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
              <IconSearch size={18} />
            </span>
            <Input
              id={oppSearchId}
              type="search"
              value={oppSearch}
              onChange={(e) => setOppSearch(e.target.value)}
              placeholder="Cari nama lomba atau penyelenggara"
              className="pl-10"
            />
          </div>

          {filteredOpps.length === 0 ? (
            <p className="text-sm text-muted">Tidak ada peluang yang cocok. Gunakan input manual.</p>
          ) : (
            <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-control border border-border bg-surface-1">
              {filteredOpps.map((opp) => (
                <li key={opp.id_kompetisi}>
                  <button
                    type="button"
                    onClick={() => selectOpportunity(opp)}
                    className="flex min-h-14 w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-surface-2"
                  >
                    <span className="font-display text-sm font-bold text-text">
                      {opp.nama_kompetisi}
                    </span>
                    <span className="text-xs text-muted">
                      {opp.penyelenggara} ({opp.tingkat}, {opp.kategori})
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <Button
            type="button"
            variant="secondary"
            size="lg"
            fullWidth
            onClick={() => selectOpportunity(null)}
          >
            Lomba tidak ada di daftar, isi manual
          </Button>
        </div>
      </BottomSheet>
    </main>
  );
}
