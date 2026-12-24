'use client';

import { useId, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconPencil, IconPlus } from '@/components/icons';
import {
  BottomSheet,
  Button,
  FileUploader,
  FormField,
  Input,
  Select,
  type UploadedMediaItem,
} from '@/components/ui';
import { addStage, resubmitStage } from '../actions';
import {
  EVIDENCE_FILE_LABELS,
  FILE_LIMIT_BY_KIND,
  STAGE_SHORT_LABELS,
  WINNER_CODES,
  WINNER_CODE_LABELS,
  getStageFileRequirements,
  validateStageFiles,
  type EvidenceFileKind,
  type ParticipationStage,
  type WinnerCode,
} from '../schema';

interface AddStageButtonProps {
  idPartisipasi: number;
  hasKompetisi: boolean;
  missingStages: ParticipationStage[];
  todayWita: string;
}

export function AddStageButton({
  idPartisipasi,
  hasKompetisi,
  missingStages,
  todayWita,
}: AddStageButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [tahap, setTahap] = useState<ParticipationStage>(missingStages[0] ?? 'finalis');
  const [tanggal, setTanggal] = useState(todayWita);
  const [kodePeringkat, setKodePeringkat] = useState<string>('');
  const [labelPeringkat, setLabelPeringkat] = useState('');
  const [filesByKind, setFilesByKind] = useState<
    Partial<Record<EvidenceFileKind, UploadedMediaItem[]>>
  >({});
  const [uploadingByKind, setUploadingByKind] = useState<Record<string, boolean>>({});
  const uploadingCount = Object.values(uploadingByKind).filter(Boolean).length;
  const [error, setError] = useState<string | null>(null);

  const tahapId = useId();
  const tanggalId = useId();
  const kodeId = useId();
  const labelId = useId();

  const fileReqs = useMemo(
    () => getStageFileRequirements(tahap, hasKompetisi),
    [tahap, hasKompetisi],
  );

  if (missingStages.length === 0) return null;

  const primaryLabel =
    missingStages.length === 1 && missingStages[0] === 'pemenang'
      ? 'Laporkan hasil akhir'
      : missingStages.includes('finalis')
        ? 'Laporkan lolos finalis'
        : 'Tambah tahap';

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const allowed = new Set<EvidenceFileKind>([...fileReqs.required, ...fileReqs.optional]);
    const berkas: Array<{ id_media: string; jenis_berkas: EvidenceFileKind }> = [];
    for (const kind of allowed) {
      for (const item of filesByKind[kind] ?? []) {
        berkas.push({ id_media: item.id_media, jenis_berkas: kind });
      }
    }

    const fileCheck = validateStageFiles({ tahap, hasKompetisi, files: berkas });
    if (!fileCheck.ok) {
      setError(fileCheck.error);
      return;
    }

    startTransition(async () => {
      const res = await addStage({
        id_partisipasi: idPartisipasi,
        tahap,
        tanggal,
        kode_peringkat: tahap === 'pemenang' ? (kodePeringkat as WinnerCode) : null,
        label_peringkat: tahap === 'pemenang' ? labelPeringkat : null,
        berkas,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success('Laporan terkirim. Kompres akan memverifikasinya.');
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="primary"
        size="lg"
        onClick={() => {
          setError(null);
          setTahap(missingStages[0] ?? 'finalis');
          setOpen(true);
        }}
      >
        <IconPlus size={18} />
        <span>{primaryLabel}</span>
      </Button>

      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title="Tambah tahap lomba"
        description="Laporkan perkembangan tahap berikutnya untuk diverifikasi Departemen Kompres."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-control border border-danger bg-surface-1 px-4 py-3 text-sm text-danger"
            >
              {error}
            </div>
          ) : null}

          <FormField id={tahapId} label="Tahap yang dilaporkan">
            <Select
              id={tahapId}
              value={tahap}
              onChange={(e) => setTahap(e.target.value as ParticipationStage)}
              disabled={isPending}
            >
              {missingStages.map((s) => (
                <option key={s} value={s}>
                  {STAGE_SHORT_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id={tanggalId}
            label={tahap === 'submit' ? 'Tanggal submit karya' : 'Tanggal pengumuman'}
          >
            <Input
              id={tanggalId}
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              disabled={isPending}
              required
            />
          </FormField>

          {tahap === 'pemenang' ? (
            <div className="space-y-3 rounded-control border border-border bg-surface-1 p-3">
              <FormField id={kodeId} label="Kategori peringkat">
                <Select
                  id={kodeId}
                  value={kodePeringkat}
                  onChange={(e) => {
                    const val = e.target.value as WinnerCode | '';
                    setKodePeringkat(val);
                    if (!labelPeringkat && val && val !== 'penghargaan_khusus') {
                      setLabelPeringkat(WINNER_CODE_LABELS[val]);
                    }
                  }}
                  disabled={isPending}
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

              <FormField id={labelId} label="Label peringkat tampilan">
                <Input
                  id={labelId}
                  value={labelPeringkat}
                  onChange={(e) => setLabelPeringkat(e.target.value)}
                  placeholder="Contoh: Juara 1 atau Best Paper"
                  disabled={isPending}
                  required
                />
              </FormField>
            </div>
          ) : null}

          {[...fileReqs.required, ...fileReqs.optional].map((kind) => (
            <div key={kind} className="rounded-control border border-border bg-surface-1 p-3">
              <FileUploader
                label={EVIDENCE_FILE_LABELS[kind]}
                value={filesByKind[kind] ?? []}
                onChange={(next) => setFilesByKind((p) => ({ ...p, [kind]: next }))}
                onUploadingChange={(busy) =>
                  setUploadingByKind((prev) =>
                    prev[kind] === busy ? prev : { ...prev, [kind]: busy },
                  )
                }
                maxFiles={FILE_LIMIT_BY_KIND[kind]}
                visibility="privat"
                imagesOnly={kind === 'dokumentasi'}
                required={fileReqs.required.includes(kind)}
              />
            </div>
          ))}

          <div className="flex items-center gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={isPending || uploadingCount > 0}
            >
              {uploadingCount > 0
                ? 'Menunggu unggahan...'
                : isPending
                  ? 'Mengirim...'
                  : 'Kirim laporan'}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </>
  );
}

interface ResubmitStageButtonProps {
  idTahap: number;
  tahap: ParticipationStage;
  hasKompetisi: boolean;
  initialTanggal: string;
  initialKodePeringkat: string | null;
  initialLabelPeringkat: string | null;
  initialFiles: Array<{
    jenis_berkas: EvidenceFileKind;
    media: UploadedMediaItem;
  }>;
}

export function ResubmitStageButton({
  idTahap,
  tahap,
  hasKompetisi,
  initialTanggal,
  initialKodePeringkat,
  initialLabelPeringkat,
  initialFiles,
}: ResubmitStageButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [tanggal, setTanggal] = useState(initialTanggal);
  const [kodePeringkat, setKodePeringkat] = useState(initialKodePeringkat ?? '');
  const [labelPeringkat, setLabelPeringkat] = useState(initialLabelPeringkat ?? '');
  const [filesByKind, setFilesByKind] = useState<
    Partial<Record<EvidenceFileKind, UploadedMediaItem[]>>
  >(() => {
    const map: Partial<Record<EvidenceFileKind, UploadedMediaItem[]>> = {};
    for (const f of initialFiles) {
      map[f.jenis_berkas] = [...(map[f.jenis_berkas] ?? []), f.media];
    }
    return map;
  });
  const [uploadingByKind, setUploadingByKind] = useState<Record<string, boolean>>({});
  const uploadingCount = Object.values(uploadingByKind).filter(Boolean).length;
  const [error, setError] = useState<string | null>(null);

  const tanggalId = useId();
  const kodeId = useId();
  const labelId = useId();

  const fileReqs = useMemo(
    () => getStageFileRequirements(tahap, hasKompetisi),
    [tahap, hasKompetisi],
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const allowed = new Set<EvidenceFileKind>([...fileReqs.required, ...fileReqs.optional]);
    const berkas: Array<{ id_media: string; jenis_berkas: EvidenceFileKind }> = [];
    for (const kind of allowed) {
      for (const item of filesByKind[kind] ?? []) {
        berkas.push({ id_media: item.id_media, jenis_berkas: kind });
      }
    }

    const fileCheck = validateStageFiles({ tahap, hasKompetisi, files: berkas });
    if (!fileCheck.ok) {
      setError(fileCheck.error);
      return;
    }

    startTransition(async () => {
      const res = await resubmitStage({
        id_tahap: idTahap,
        tanggal,
        kode_peringkat: tahap === 'pemenang' ? (kodePeringkat as WinnerCode) : null,
        label_peringkat: tahap === 'pemenang' ? labelPeringkat : null,
        berkas,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success('Perbaikan dikirim ulang untuk diverifikasi Kompres.');
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="primary"
        size="md"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <IconPencil size={16} />
        <span>Perbaiki dan kirim ulang</span>
      </Button>

      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={`Perbaiki tahap ${STAGE_SHORT_LABELS[tahap]}`}
        description="Perbaiki data atau bukti sesuai catatan verifikator lalu kirim ulang."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-control border border-danger bg-surface-1 px-4 py-3 text-sm text-danger"
            >
              {error}
            </div>
          ) : null}

          <FormField id={tanggalId} label="Tanggal">
            <Input
              id={tanggalId}
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              disabled={isPending}
              required
            />
          </FormField>

          {tahap === 'pemenang' ? (
            <div className="space-y-3 rounded-control border border-border bg-surface-1 p-3">
              <FormField id={kodeId} label="Kategori peringkat">
                <Select
                  id={kodeId}
                  value={kodePeringkat}
                  onChange={(e) => setKodePeringkat(e.target.value)}
                  disabled={isPending}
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

              <FormField id={labelId} label="Label peringkat tampilan">
                <Input
                  id={labelId}
                  value={labelPeringkat}
                  onChange={(e) => setLabelPeringkat(e.target.value)}
                  disabled={isPending}
                  required
                />
              </FormField>
            </div>
          ) : null}

          {[...fileReqs.required, ...fileReqs.optional].map((kind) => (
            <div key={kind} className="rounded-control border border-border bg-surface-1 p-3">
              <FileUploader
                label={EVIDENCE_FILE_LABELS[kind]}
                value={filesByKind[kind] ?? []}
                onChange={(next) => setFilesByKind((p) => ({ ...p, [kind]: next }))}
                onUploadingChange={(busy) =>
                  setUploadingByKind((prev) =>
                    prev[kind] === busy ? prev : { ...prev, [kind]: busy },
                  )
                }
                maxFiles={FILE_LIMIT_BY_KIND[kind]}
                visibility="privat"
                imagesOnly={kind === 'dokumentasi'}
                required={fileReqs.required.includes(kind)}
              />
            </div>
          ))}

          <div className="flex items-center gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={isPending || uploadingCount > 0}
            >
              {uploadingCount > 0
                ? 'Menunggu unggahan...'
                : isPending
                  ? 'Mengirim ulang...'
                  : 'Kirim ulang'}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </>
  );
}
