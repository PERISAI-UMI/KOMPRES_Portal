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
  paginateItems,
} from '@/components/ui';
import { saveCategory } from '../actions';
import type { CategoryListItem } from '../queries';

interface CategoryManagerProps {
  categories: CategoryListItem[];
}

interface FormState {
  id_kategori?: number;
  nama_kategori: string;
  urutan: string;
  is_utama: boolean;
  is_active: boolean;
}

export function CategoryManager({ categories }: CategoryManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pagedCategories = paginateItems(categories, page, 10);
  const [form, setForm] = useState<FormState>({
    nama_kategori: '',
    urutan: String(categories.length + 1),
    is_utama: false,
    is_active: true,
  });

  const nameId = useId();
  const orderId = useId();
  const utamaId = useId();
  const activeId = useId();

  function openCreate() {
    setFormError(null);
    const nextOrder =
      categories.length > 0 ? Math.max(...categories.map((c) => c.urutan)) + 1 : 1;
    setForm({
      id_kategori: undefined,
      nama_kategori: '',
      urutan: String(nextOrder),
      is_utama: false,
      is_active: true,
    });
    setSheetOpen(true);
  }

  function openEdit(item: CategoryListItem) {
    setFormError(null);
    setForm({
      id_kategori: item.id_kategori,
      nama_kategori: item.nama_kategori,
      urutan: String(item.urutan),
      is_utama: item.is_utama === 1,
      is_active: item.is_active === 1,
    });
    setSheetOpen(true);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const res = await saveCategory({
        id_kategori: form.id_kategori,
        nama_kategori: form.nama_kategori,
        urutan: Number.parseInt(form.urutan, 10) || 0,
        is_utama: form.is_utama,
        is_active: form.is_active,
      });

      if (!res.ok) {
        setFormError(res.error);
        toast.error(res.error);
        return;
      }

      toast.success(
        form.id_kategori ? 'Perubahan kategori disimpan.' : 'Kategori lomba ditambahkan.',
      );
      setSheetOpen(false);
      router.refresh();
    });
  }

  function handleToggleActive(item: CategoryListItem) {
    const nextActive = item.is_active !== 1;
    startTransition(async () => {
      const res = await saveCategory({
        id_kategori: item.id_kategori,
        nama_kategori: item.nama_kategori,
        urutan: item.urutan,
        is_utama: item.is_utama === 1,
        is_active: nextActive,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(nextActive ? 'Kategori diaktifkan.' : 'Kategori dinonaktifkan.');
      router.refresh();
    });
  }

  const activeCount = categories.filter((c) => c.is_active === 1).length;
  const utamaCount = categories.filter((c) => c.is_utama === 1 && c.is_active === 1).length;

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Kategori lomba"
        description="Daftar baku kategori lomba untuk peluang dan pelaporan pengurus. Nonaktifkan kategori yang tidak dipakai agar arsip lomba lama tetap utuh."
        action={
          <Button variant="primary" size="md" onClick={openCreate}>
            <IconPlus size={16} />
            <span>Tambah kategori</span>
          </Button>
        }
      />

      <section
        aria-label="Ringkasan kategori"
        className="flex flex-wrap items-center gap-6 border-y border-border py-4"
      >
        <div>
          <p className="text-xs text-muted">Kategori aktif</p>
          <p className="font-display text-2xl font-extrabold text-text tabular-nums">
            {activeCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Bidang utama organisasi</p>
          <p className="font-display text-2xl font-extrabold text-accent-text tabular-nums">
            {utamaCount}
          </p>
        </div>
        <p className="max-w-[55ch] text-xs text-muted">
          Tanda bidang utama merujuk pada lima bidang utama organisasi di SOP PSDM Tabel C no. 14
          (lomba di luar bidang utama masih dalam lingkup riset memperoleh +7 poin).
        </p>
      </section>

      {categories.length === 0 ? (
        <EmptyState
          message="Belum ada kategori lomba. Tambahkan kategori pertama untuk mulai menerima laporan."
          actionLabel="Tambah kategori"
          onAction={openCreate}
        />
      ) : (
        <div className="space-y-4">
          <ul className="divide-y divide-border border-b border-border">
            {pagedCategories.items.map((item) => {
            const isActive = item.is_active === 1;
            const isUtama = item.is_utama === 1;

            return (
              <li
                key={item.id_kategori}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-muted tabular-nums">
                      #{item.urutan}
                    </span>
                    <p
                      className={
                        isActive
                          ? 'font-display text-base font-bold text-text'
                          : 'font-display text-base font-bold text-muted line-through'
                      }
                    >
                      {item.nama_kategori}
                    </p>
                    {isUtama ? (
                      <span className="inline-flex items-center gap-1 rounded-chip border border-accent-border bg-accent-subtle px-2.5 py-0.5 text-xs font-bold text-accent-text">
                        <IconCheck size={12} />
                        <span>Bidang utama</span>
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      {isActive ? <IconCheck size={14} /> : <IconClock size={14} />}
                      <span>{isActive ? 'Aktif' : 'Nonaktif'}</span>
                    </span>
                    <span className="tabular-nums">Dipakai {item.usageCount} data</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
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
              </li>
            );
          })}
          </ul>

          <Pagination
            page={pagedCategories.page}
            totalPages={pagedCategories.totalPages}
            totalItems={pagedCategories.total}
            pageSize={10}
            itemLabel="kategori"
            ariaLabel="Navigasi halaman kategori lomba"
            onPageChange={setPage}
          />
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={form.id_kategori ? 'Ubah kategori lomba' : 'Tambah kategori lomba'}
        description="Kategori aktif langsung tersedia pada form peluang dan laporan lomba."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <Alert variant="danger" title="Gagal menyimpan kategori" onDismiss={() => setFormError(null)}>
              {formError}
            </Alert>
          ) : null}

          <FormField id={nameId} label="Nama kategori">
            <Input
              id={nameId}
              value={form.nama_kategori}
              onChange={(e) => setForm((prev) => ({ ...prev, nama_kategori: e.target.value }))}
              placeholder="Contoh: KTI/Essay atau Karya Tulis Ilmiah"
              disabled={isPending}
              required
            />
          </FormField>

          <FormField
            id={orderId}
            label="Urutan tampilan"
            hint="Angka lebih kecil tampil lebih atas di daftar pilihan."
          >
            <Input
              id={orderId}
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

          <div className="flex min-h-11 items-start gap-3 rounded-control border border-border bg-surface-1 p-3">
            <input
              id={utamaId}
              type="checkbox"
              checked={form.is_utama}
              onChange={(e) => setForm((prev) => ({ ...prev, is_utama: e.target.checked }))}
              disabled={isPending}
              className="mt-1 h-5 w-5 accent-accent"
            />
            <div className="space-y-0.5">
              <label htmlFor={utamaId} className="block cursor-pointer text-sm font-bold text-text">
                Bidang utama organisasi
              </label>
              <p className="text-xs text-muted">
                Tandai jika termasuk lima bidang utama PERISAI sesuai SOP PSDM.
              </p>
            </div>
          </div>

          {form.id_kategori ? (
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
              <span className="text-sm font-bold text-text">Kategori aktif</span>
            </label>
          ) : null}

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
                : form.id_kategori
                  ? 'Simpan perubahan'
                  : 'Simpan kategori'}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </main>
  );
}
