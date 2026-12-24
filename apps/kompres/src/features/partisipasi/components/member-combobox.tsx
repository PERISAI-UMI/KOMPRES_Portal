'use client';

import { useId, useMemo, useState } from 'react';
import { IconCheck, IconClose, IconPlus, IconSearch, IconUsers } from '@/components/icons';
import { BottomSheet, Button, Input } from '@/components/ui';
import type { SelectableMember } from '../queries';
import type { TeamMemberInput } from '../schema';

interface MemberComboboxProps {
  members: SelectableMember[];
  selected: TeamMemberInput[];
  onChange: (next: TeamMemberInput[]) => void;
  error?: string;
}

/**
 * Pemilih anggota tim berbasis BottomSheet (vaul):
 * cari anggota PERISAI aktif lewat nama, PRN, atau NIM, atau tambahkan rekan non-PERISAI.
 */
export function MemberCombobox({
  members,
  selected,
  onChange,
  error,
}: MemberComboboxProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [externalName, setExternalName] = useState('');
  const searchId = useId();
  const externalId = useId();

  const selectedPrns = useMemo(
    () => new Set(selected.map((s) => s.id_perisai).filter((v): v is string => v !== null)),
    [selected],
  );

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members.slice(0, 30);
    return members
      .filter(
        (m) =>
          m.nama_lengkap.toLowerCase().includes(q) ||
          m.id_perisai.toLowerCase().includes(q) ||
          m.nim.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [members, query]);

  function togglePerisaiMember(member: SelectableMember) {
    if (selectedPrns.has(member.id_perisai)) {
      onChange(selected.filter((s) => s.id_perisai !== member.id_perisai));
    } else {
      onChange([
        ...selected,
        { id_perisai: member.id_perisai, nama_anggota: member.nama_lengkap },
      ]);
    }
  }

  function addExternalMember() {
    const clean = externalName.trim();
    if (clean.length < 2) return;
    onChange([...selected, { id_perisai: null, nama_anggota: clean }]);
    setExternalName('');
  }

  function removeAt(index: number) {
    onChange(selected.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-text">Anggota tim lainnya</p>
        <Button type="button" variant="secondary" size="md" onClick={() => setSheetOpen(true)}>
          <IconPlus size={18} />
          <span>Tambah anggota tim</span>
        </Button>
      </div>

      {selected.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-1 px-4 py-3 text-sm text-muted">
          Belum ada rekan tim yang dipilih. Tambahkan anggota PERISAI aktif atau rekan non-PERISAI.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-control border border-border bg-surface-1">
          {selected.map((member, index) => (
            <li
              key={`${member.id_perisai ?? 'ext'}-${member.nama_anggota}-${index}`}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-text">{member.nama_anggota}</p>
                <p className="text-xs text-muted">
                  {member.id_perisai
                    ? `${member.id_perisai} (Anggota PERISAI, mendapat poin penuh)`
                    : 'Rekan non-PERISAI (tanpa poin)'}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Hapus ${member.nama_anggota} dari tim`}
                onClick={() => removeAt(index)}
              >
                <IconClose size={18} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Pilih anggota tim"
        description="Cari anggota PERISAI aktif berdasarkan nama, PRN, atau NIM, atau tambahkan rekan dari luar PERISAI."
      >
        <div className="space-y-5">
          <div className="space-y-3">
            <label htmlFor={searchId} className="block text-sm font-bold text-text">
              Cari anggota PERISAI aktif
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
                <IconSearch size={18} />
              </span>
              <Input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ketik nama, PRN, atau NIM"
                className="pl-10"
              />
            </div>

            {filteredMembers.length === 0 ? (
              <p className="text-sm text-muted">Tidak ada anggota aktif yang cocok.</p>
            ) : (
              <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-control border border-border bg-surface-1">
                {filteredMembers.map((member) => {
                  const isPicked = selectedPrns.has(member.id_perisai);
                  return (
                    <li key={member.id_perisai}>
                      <button
                        type="button"
                        onClick={() => togglePerisaiMember(member)}
                        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-surface-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-text">
                            {member.nama_lengkap}
                          </p>
                          <p className="text-xs text-muted tabular-nums">
                            {member.id_perisai} / {member.nim}
                          </p>
                        </div>
                        <span
                          className={
                            isPicked
                              ? 'flex h-7 w-7 shrink-0 items-center justify-center rounded-chip bg-accent text-on-accent'
                              : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-chip border border-border text-muted'
                          }
                        >
                          {isPicked ? <IconCheck size={16} /> : <IconPlus size={16} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <label htmlFor={externalId} className="flex items-center gap-2 text-sm font-bold text-text">
              <IconUsers size={16} />
              <span>Tambah rekan non-PERISAI</span>
            </label>
            <div className="flex gap-2">
              <Input
                id={externalId}
                value={externalName}
                onChange={(e) => setExternalName(e.target.value)}
                placeholder="Nama lengkap rekan luar PERISAI"
              />
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={externalName.trim().length < 2}
                onClick={addExternalMember}
                className="shrink-0"
              >
                Tambah
              </Button>
            </div>
            <p className="text-xs text-muted">
              Rekan non-PERISAI dicatat dalam daftar tim dan sertifikat, tanpa memperoleh poin
              PSDM.
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => setSheetOpen(false)}
          >
            Selesai memilih ({selected.length})
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
