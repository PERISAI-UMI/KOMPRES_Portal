'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconCheck, IconClock, IconPencil, IconPlus } from '@/components/icons';
import {
  Alert,
  BottomSheet,
  Button,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Pagination,
  Select,
  paginateItems,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatWitaDate } from '@/lib/time';
import { saveCapaian } from '../actions';
import type { CapaianListItem } from '../queries';
import {
  BONUS_KETUA_TIM_LABEL,
  BONUS_KETUA_TIM_POIN,
  BONUS_KETUA_TIM_SOP_REF,
  CAPAIAN_STAGES,
  CAPAIAN_STAGE_LABELS,
  type CapaianStage,
} from '../schema';

interface CapaianManagerProps {
  items: CapaianListItem[];
}

interface FormState {
  id_capaian?: number;
  kode: string;
  nama: string;
  tahap: CapaianStage;
  ditetapkan_psdm: boolean;
  poin: string;
  sop_ref: string;
  is_v1: boolean;
  hanya_kategori_utama: boolean;
  urutan: string;
  is_active: boolean;
}

export function CapaianManager({ items }: CapaianManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [stageFilter, setStageFilter] = useState<'semua' | CapaianStage>('semua');
  const [showAllScope, setShowAllScope] = useState(false);
  const [page, setPage] = useState(1);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    kode: '',
    nama: '',
    tahap: 'pemenang',
    ditetapkan_psdm: false,
    poin: '10',
    sop_ref: '',
    is_v1: true,
    hanya_kategori_utama: false,
    urutan: String(items.length + 1),
    is_active: true,
  });

  const kodeId = useId();
  const namaId = useId();
  const tahapId = useId();
  const psdmId = useId();
  const poinId = useId();
  const sopId = useId();
  const urutanId = useId();
  const v1Id = useId();
  const utamaId = useId();
  const activeId = useId();

  const filteredItems = items.filter((item) => {
    if (stageFilter !== 'semua' && item.tahap !== stageFilter) return false;
    if (!showAllScope && (item.is_v1 !== 1 || item.is_active !== 1)) return false;
    return true;
  });
  const pagedItems = paginateItems(filteredItems, page, 10);

  function openCreate() {
    setFormError(null);
    const nextOrder = items.length > 0 ? Math.max(...items.map((c) => c.urutan)) + 1 : 1;
    setForm({
      id_capaian: undefined,
      kode: '',
      nama: '',
      tahap: stageFilter === 'semua' ? 'pemenang' : stageFilter,
      ditetapkan_psdm: false,
      poin: '10',
      sop_ref: '',
      is_v1: true,
      hanya_kategori_utama: false,
      urutan: String(nextOrder),
      is_active: true,
    });
    setSheetOpen(true);
  }

  function openEdit(item: CapaianListItem) {
    setFormError(null);
    setForm({
      id_capaian: item.id_capaian,
      kode: item.kode,
      nama: item.nama,
      tahap: item.tahap,
      ditetapkan_psdm: item.poin === null,
      poin: item.poin === null ? '' : String(item.poin),
      sop_ref: item.sop_ref,
      is_v1: item.is_v1 === 1,
      hanya_kategori_utama: item.hanya_kategori_utama === 1,
      urutan: String(item.urutan),
      is_active: item.is_active === 1,
    });
    setSheetOpen(true);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsedPoin = form.ditetapkan_psdm
      ? null
      : form.poin.trim() === ''
        ? null
        : Number.parseInt(form.poin, 10);

    if (!form.ditetapkan_psdm && (parsedPoin === null || Number.isNaN(parsedPoin))) {
      setFormError('Masukkan angka poin yang valid atau tandai "Ditetapkan PSDM".');
      return;
    }

    startTransition(async () => {
      const res = await saveCapaian({
        id_capaian: form.id_capaian,
        kode: form.kode,
        nama: form.nama,
        tahap: form.tahap,
        ditetapkan_psdm: form.ditetapkan_psdm,
        poin: parsedPoin,
        sop_ref: form.sop_ref,
        is_v1: form.is_v1,
        hanya_kategori_utama: form.hanya_kategori_utama,
        urutan: Number.parseInt(form.urutan, 10) || 0,
        is_active: form.is_active,
      });

      if (!res.ok) {
        setFormError(res.error);
        toast.error(res.error);
        return;
      }

      toast.success(
        form.id_capaian ? 'Perubahan capaian disimpan.' : 'Capaian baru ditambahkan ke katalog.',
      );
      setSheetOpen(false);
      router.refresh();
    });
  }

  function handleToggleActive(item: CapaianListItem) {
    const nextActive = item.is_active !== 1;
    startTransition(async () => {
      const res = await saveCapaian({
        id_capaian: item.id_capaian,
        kode: item.kode,
        nama: item.nama,
        tahap: item.tahap,
        ditetapkan_psdm: item.poin === null,
        poin: item.poin,
        sop_ref: item.sop_ref,
        is_v1: item.is_v1 === 1,
        hanya_kategori_utama: item.hanya_kategori_utama === 1,
        urutan: item.urutan,
        is_active: nextActive,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(nextActive ? 'Capaian diaktifkan.' : 'Capaian dinonaktifkan.');
      router.refresh();
    });
  }

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Katalog capaian"
        description="Daftar capaian dan poin sesuai SOP PSDM 2026/2027 Lampiran I Tabel C. Perubahan poin hanya berlaku untuk verifikasi baru dan tidak mengubah poin lama."
        action={
          <Button variant="primary" size="md" onClick={openCreate}>
            <IconPlus size={16} />
            <span>Tambah capaian</span>
          </Button>
        }
      />

      <section
        aria-label="Ketentuan bonus tetap"
        className="flex flex-col justify-between gap-2 rounded-surface border border-border bg-surface-1 px-4 py-3 sm:flex-row sm:items-center"
      >
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-text">Bonus otomatis: {BONUS_KETUA_TIM_LABEL}</p>
          <p className="text-xs text-muted">
            Diberikan sekali per lomba tim kepada Ketua Tim ber-PRN ({BONUS_KETUA_TIM_SOP_REF}).
          </p>
        </div>
        <p className="font-display text-xl font-extrabold text-accent-text tabular-nums">
          +{BONUS_KETUA_TIM_POIN}
        </p>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Filter tahap capaian" className="flex flex-wrap gap-2">
          {(['semua', ...CAPAIAN_STAGES] as const).map((stage) => {
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStageFilter(stage);
                  setPage(1);
                }}
                className={cn(
                  'min-h-11 rounded-control border px-3.5 text-sm font-bold transition-colors duration-150',
                  active
                    ? 'border-accent-border bg-accent-subtle text-accent-text'
                    : 'border-border bg-surface-1 text-muted hover:border-border-strong hover:text-text',
                )}
              >
                {stage === 'semua' ? 'Semua tahap' : CAPAIAN_STAGE_LABELS[stage]}
              </button>
            );
          })}
        </div>

        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={showAllScope}
            onChange={(e) => {
              setShowAllScope(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 accent-accent"
          />
          <span>Tampilkan non-lomba dan nonaktif</span>
        </label>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          message="Tidak ada capaian pada filter ini. Ubah filter atau tambahkan capaian baru."
          actionLabel="Tambah capaian"
          onAction={openCreate}
        />
      ) : (
        <div className="space-y-4">
          <ul className="divide-y divide-border border-y border-border">
            {pagedItems.items.map((item) => {
            const isActive = item.is_active === 1;
            const isV1 = item.is_v1 === 1;

            return (
              <li
                key={item.id_capaian}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-xs font-bold text-text">
                      {CAPAIAN_STAGE_LABELS[item.tahap]}
                    </span>
                    <span className="text-xs font-bold text-muted">SOP {item.sop_ref}</span>
                    <span className="text-xs text-muted">{item.kode}</span>
                    {!isV1 ? (
                      <span className="rounded-chip border border-border bg-surface-1 px-2 py-0.5 text-xs text-muted">
                        Non-lomba (PSDM)
                      </span>
                    ) : null}
                  </div>

                  <p
                    className={cn(
                      'max-w-[65ch] text-base font-bold',
                      isActive ? 'text-text' : 'text-muted line-through',
                    )}
                  >
                    {item.nama}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      {isActive ? <IconCheck size={14} /> : <IconClock size={14} />}
                      <span>{isActive ? 'Aktif' : 'Nonaktif'}</span>
                    </span>
                    <span className="tabular-nums">Dipakai {item.usageCount} tahap</span>
                    {item.diperbaruiOlehNama ? (
                      <span>
                        Diubah {item.diperbaruiOlehNama} pada {formatWitaDate(item.updated_at)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                  <div className="text-left sm:text-right">
                    {item.poin === null ? (
                      <span className="rounded-chip border border-border-strong bg-surface-2 px-2.5 py-1 text-xs font-bold text-text">
                        Ditetapkan PSDM
                      </span>
                    ) : (
                      <p
                        className={cn(
                          'font-display text-xl font-extrabold tabular-nums',
                          item.poin > 0 ? 'text-accent-text' : 'text-muted',
                        )}
                      >
                        {item.poin > 0 ? `+${item.poin}` : '0'}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={isPending}
                      onClick={() => openEdit(item)}
                    >
                      <IconPencil size={16} />
                      <span>Ubah</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="md"
                      disabled={isPending}
                      onClick={() => handleToggleActive(item)}
                    >
                      {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
          </ul>

          <Pagination
            page={pagedItems.page}
            totalPages={pagedItems.totalPages}
            totalItems={pagedItems.total}
            pageSize={10}
            itemLabel="capaian"
            ariaLabel="Navigasi halaman katalog capaian"
            onPageChange={setPage}
          />
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={form.id_capaian ? 'Ubah capaian SOP' : 'Tambah capaian SOP'}
        description="Perubahan tidak memengaruhi poin yang sudah tercatat di T_Poin_Lomba."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <Alert variant="danger" title="Gagal menyimpan capaian" onDismiss={() => setFormError(null)}>
              {formError}
            </Alert>
          ) : null}

          <FormField
            id={kodeId}
            label="Kode capaian"
            hint="Huruf kapital, angka, dan garis bawah. Contoh: JUARA_NASIONAL"
          >
            <Input
              id={kodeId}
              value={form.kode}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, kode: e.target.value.toUpperCase() }))
              }
              placeholder="JUARA_NASIONAL"
              disabled={isPending}
              required
            />
          </FormField>

          <FormField id={namaId} label="Nama capaian">
            <Input
              id={namaId}
              value={form.nama}
              onChange={(e) => setForm((prev) => ({ ...prev, nama: e.target.value }))}
              placeholder="Juara lomba tingkat nasional"
              disabled={isPending}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id={tahapId} label="Tahap">
              <Select
                id={tahapId}
                value={form.tahap}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, tahap: e.target.value as CapaianStage }))
                }
                disabled={isPending}
              >
                {CAPAIAN_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {CAPAIAN_STAGE_LABELS[stage]}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id={sopId} label="Referensi SOP">
              <Input
                id={sopId}
                value={form.sop_ref}
                onChange={(e) => setForm((prev) => ({ ...prev, sop_ref: e.target.value }))}
                placeholder="C.6"
                disabled={isPending}
                required
              />
            </FormField>
          </div>

          <div className="flex min-h-11 items-start gap-3 rounded-control border border-border bg-surface-1 p-3">
            <input
              id={psdmId}
              type="checkbox"
              checked={form.ditetapkan_psdm}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  ditetapkan_psdm: e.target.checked,
                  poin: e.target.checked ? '' : prev.poin || '0',
                }))
              }
              disabled={isPending}
              className="mt-1 h-5 w-5 accent-accent"
            />
            <div className="space-y-0.5">
              <label htmlFor={psdmId} className="block cursor-pointer text-sm font-bold text-text">
                Poin ditetapkan PSDM
              </label>
              <p className="text-xs text-muted">
                Aktifkan untuk capaian di luar tabel SOP (SOP Pasal 7 ayat 3).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id={poinId} label="Nilai poin">
              <Input
                id={poinId}
                type="number"
                min={0}
                max={500}
                inputMode="numeric"
                value={form.ditetapkan_psdm ? '' : form.poin}
                onChange={(e) => setForm((prev) => ({ ...prev, poin: e.target.value }))}
                placeholder={form.ditetapkan_psdm ? 'Ditetapkan PSDM' : '25'}
                disabled={isPending || form.ditetapkan_psdm}
                required={!form.ditetapkan_psdm}
              />
            </FormField>

            <FormField id={urutanId} label="Urutan">
              <Input
                id={urutanId}
                type="number"
                min={0}
                max={999}
                inputMode="numeric"
                value={form.urutan}
                onChange={(e) => setForm((prev) => ({ ...prev, urutan: e.target.value }))}
                disabled={isPending}
                required
              />
            </FormField>
          </div>

          <div className="space-y-2">
            <label
              htmlFor={v1Id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-surface-1 p-3"
            >
              <input
                id={v1Id}
                type="checkbox"
                checked={form.is_v1}
                onChange={(e) => setForm((prev) => ({ ...prev, is_v1: e.target.checked }))}
                disabled={isPending}
                className="h-5 w-5 accent-accent"
              />
              <span className="text-sm font-bold text-text">
                Tampilkan pada pilihan verifikasi portal Kompres (v1)
              </span>
            </label>

            <label
              htmlFor={utamaId}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-surface-1 p-3"
            >
              <input
                id={utamaId}
                type="checkbox"
                checked={form.hanya_kategori_utama}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, hanya_kategori_utama: e.target.checked }))
                }
                disabled={isPending}
                className="h-5 w-5 accent-accent"
              />
              <span className="text-sm font-bold text-text">
                Khusus lima bidang utama organisasi
              </span>
            </label>

            {form.id_capaian ? (
              <label
                htmlFor={activeId}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-surface-1 p-3"
              >
                <input
                  id={activeId}
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                  disabled={isPending}
                  className="h-5 w-5 accent-accent"
                />
                <span className="text-sm font-bold text-text">Capaian aktif</span>
              </label>
            ) : null}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => setSheetOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="lg" fullWidth disabled={isPending}>
              {isPending
                ? 'Menyimpan...'
                : form.id_capaian
                  ? 'Simpan perubahan'
                  : 'Simpan capaian'}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </main>
  );
}
