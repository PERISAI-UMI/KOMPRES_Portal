'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { IconAlertTriangle, IconChevronRight } from '@/components/icons';
import { Pagination, StatusBadge, buttonVariants, paginateItems } from '@/components/ui';
import { STAGE_SHORT_LABELS } from '@/features/partisipasi/schema';
import { formatIsoDateId, formatWitaDate } from '@/lib/time';
import type { VerificationQueueRow } from '../queries';

const columnHelper = createColumnHelper<VerificationQueueRow>();

const columns = [
  columnHelper.accessor('judul_kompetisi', {
    header: 'Kompetisi & pelapor',
    cell: (info) => {
      const row = info.row.original;
      return (
        <div className="min-w-0 space-y-1">
          <p className="font-display text-sm font-bold text-text">{row.judul_kompetisi}</p>
          <p className="text-xs text-muted">
            {row.pelaporNama} ({row.departemenNama})
          </p>
          {row.isSelfInvolved ? (
            <p className="inline-flex items-center gap-1 text-xs font-bold text-danger">
              <IconAlertTriangle size={14} />
              <span>Melibatkan Anda</span>
            </p>
          ) : null}
        </div>
      );
    },
  }),
  columnHelper.accessor('tahap', {
    header: 'Tahap',
    cell: (info) => {
      const row = info.row.original;
      return (
        <div className="space-y-1">
          <p className="text-sm font-bold text-text">{STAGE_SHORT_LABELS[row.tahap]}</p>
          <p className="text-xs text-muted">{formatIsoDateId(row.tanggal)}</p>
        </div>
      );
    },
  }),
  columnHelper.accessor('tingkat', {
    header: 'Tingkat & peserta',
    cell: (info) => {
      const row = info.row.original;
      return (
        <div className="space-y-1">
          <p className="text-sm text-text">{row.tingkat}</p>
          <p className="text-xs text-muted tabular-nums">
            {row.jenis_peserta === 'tim' ? `Tim (${row.memberCount} org)` : 'Individu'}
          </p>
        </div>
      );
    },
  }),
  columnHelper.accessor('created_at', {
    header: 'Masuk antrean',
    cell: (info) => (
      <span className="text-xs text-muted tabular-nums">
        {formatWitaDate(info.getValue())}
      </span>
    ),
  }),
  columnHelper.accessor('status_verifikasi', {
    header: 'Status',
    cell: (info) => <StatusBadge status={info.getValue()} />,
  }),
  columnHelper.display({
    id: 'aksi',
    header: 'Aksi',
    cell: (info) => (
      <Link
        href={`/kompres/verifikasi/${info.row.original.id_tahap}`}
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
      >
        Tinjau
      </Link>
    ),
  }),
];

interface VerificationQueueTableProps {
  items: VerificationQueueRow[];
}

/**
 * Antrean verifikasi: TanStack Table di desktop, daftar baris berpembatas border di HP.
 */
export function VerificationQueueTable({ items }: VerificationQueueTableProps) {
  const [page, setPage] = useState(1);
  const paged = paginateItems(items, page, 10);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: paged.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-4">
      {/* Daftar baris di HP */}
      <ul className="divide-y divide-border border-y border-border lg:hidden">
        {paged.items.map((row) => (
          <li key={row.id_tahap}>
            <Link
              href={`/kompres/verifikasi/${row.id_tahap}`}
              className="flex min-h-16 items-center justify-between gap-3 py-4 hover:bg-surface-1"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-xs font-bold text-text">
                    {STAGE_SHORT_LABELS[row.tahap]}
                  </span>
                  <span className="text-xs text-muted">{row.tingkat}</span>
                  <StatusBadge status={row.status_verifikasi} />
                </div>
                <p className="truncate font-display text-base font-bold text-text">
                  {row.judul_kompetisi}
                </p>
                <p className="truncate text-xs text-muted">
                  {row.pelaporNama} ({row.departemenNama})
                </p>
                {row.isSelfInvolved ? (
                  <p className="inline-flex items-center gap-1 text-xs font-bold text-danger">
                    <IconAlertTriangle size={14} />
                    <span>Melibatkan Anda</span>
                  </p>
                ) : null}
              </div>
              <span className="shrink-0 text-muted">
                <IconChevronRight size={18} />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {/* TanStack Table di desktop */}
      <div className="hidden overflow-x-auto rounded-surface border border-border bg-surface-1 lg:block">
        <table className="w-full border-collapse text-left">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-border bg-surface-2">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className="px-4 py-3 text-xs font-bold text-muted"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface-2/60">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3.5 align-top">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.total}
        pageSize={10}
        itemLabel="laporan"
        ariaLabel="Navigasi halaman antrean verifikasi"
        onPageChange={setPage}
      />
    </div>
  );
}
