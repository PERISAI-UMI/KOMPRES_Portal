'use client';

import { useId } from 'react';
import { useRouter } from 'next/navigation';
import { IconSearch } from '@/components/icons';
import { Button, Input, Select } from '@/components/ui';
import { COMPETITION_SCALES } from '../schema';

interface OpportunityFiltersProps {
  basePath: string;
  categories: Array<{ id_kategori: number; nama_kategori: string }>;
  initialSearch: string;
  initialKategori: string;
  initialTingkat: string;
  initialStatusBuka: 'buka' | 'tutup' | 'semua';
}

export function OpportunityFilters({
  basePath,
  categories,
  initialSearch,
  initialKategori,
  initialTingkat,
  initialStatusBuka,
}: OpportunityFiltersProps) {
  const router = useRouter();
  const searchId = useId();
  const kategoriId = useId();
  const tingkatId = useId();
  const statusId = useId();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const params = new URLSearchParams();

    const q = String(formData.get('q') ?? '').trim();
    const kategori = String(formData.get('kategori') ?? '').trim();
    const tingkat = String(formData.get('tingkat') ?? '').trim();
    const buka = String(formData.get('buka') ?? 'buka').trim();

    if (q) params.set('q', q);
    if (kategori) params.set('kategori', kategori);
    if (tingkat) params.set('tingkat', tingkat);
    if (buka && buka !== 'buka') params.set('buka', buka);

    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  }

  function handleReset() {
    router.push(basePath);
  }

  const hasFilter =
    Boolean(initialSearch) ||
    Boolean(initialKategori) ||
    Boolean(initialTingkat) ||
    initialStatusBuka !== 'buka';

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Filter peluang lomba"
      className="space-y-3 rounded-surface border border-border bg-surface-1 p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor={searchId} className="sr-only">
            Cari nama kompetisi atau penyelenggara
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
              <IconSearch size={18} />
            </span>
            <Input
              id={searchId}
              name="q"
              type="search"
              defaultValue={initialSearch}
              placeholder="Cari lomba atau penyelenggara"
              className="pl-10"
            />
          </div>
        </div>

        <div>
          <label htmlFor={kategoriId} className="sr-only">
            Filter kategori
          </label>
          <Select id={kategoriId} name="kategori" defaultValue={initialKategori}>
            <option value="">Semua kategori</option>
            {categories.map((cat) => (
              <option key={cat.id_kategori} value={String(cat.id_kategori)}>
                {cat.nama_kategori}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor={tingkatId} className="sr-only">
            Filter tingkat
          </label>
          <Select id={tingkatId} name="tingkat" defaultValue={initialTingkat}>
            <option value="">Semua tingkat</option>
            {COMPETITION_SCALES.map((scale) => (
              <option key={scale} value={scale}>
                {scale}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor={statusId} className="sr-only">
            Filter status pendaftaran
          </label>
          <Select id={statusId} name="buka" defaultValue={initialStatusBuka}>
            <option value="buka">Masih buka</option>
            <option value="semua">Semua status</option>
            <option value="tutup">Sudah tutup</option>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" size="md">
          Terapkan filter
        </Button>
        {hasFilter ? (
          <Button type="button" variant="ghost" size="md" onClick={handleReset}>
            Atur ulang
          </Button>
        ) : null}
      </div>
    </form>
  );
}
