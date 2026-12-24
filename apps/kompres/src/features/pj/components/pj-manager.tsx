'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconPlus, IconTrash, IconUsers } from '@/components/icons';
import { Alert, Button, Input, Pagination, Select, paginateItems } from '@/components/ui';
import { deletePjAssignment, savePjAssignment } from '@/features/pj/actions';
import { TRISULA_PRESETS } from '@/features/pj/schema';

interface PjAssignmentItem {
  id_pj: number;
  id_perisai: string;
  nama_pj: string;
  id_departemen: number | null;
  nama_departemen: string | null;
  singkatan: string | null;
  trisula: string | null;
  catatan: string;
  lomba_departemen: number;
}

interface PjManagerProps {
  assignments: PjAssignmentItem[];
  departments: Array<{ id_departemen: number; nama_departemen: string; singkatan: string | null }>;
  members: Array<{ id_perisai: string; nama_lengkap: string; nim: string }>;
  canManage: boolean;
}

export function PjManager({ assignments, departments, members, canManage }: PjManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [idPerisai, setIdPerisai] = useState(members[0]?.id_perisai ?? '');
  const [targetType, setTargetType] = useState<'departemen' | 'trisula'>('departemen');
  const [idDepartemen, setIdDepartemen] = useState(
    departments[0] ? String(departments[0].id_departemen) : '',
  );
  const [trisula, setTrisula] = useState<string>(TRISULA_PRESETS[0]);
  const [catatan, setCatatan] = useState('');
  const [page, setPage] = useState(1);
  const [actionAlert, setActionAlert] = useState<{
    variant: 'danger' | 'success';
    message: string;
  } | null>(null);

  const pagedAssignments = paginateItems(assignments, page, 10);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await savePjAssignment({
          id_perisai: idPerisai,
          target_type: targetType,
          id_departemen: targetType === 'departemen' ? Number(idDepartemen) : null,
          trisula: targetType === 'trisula' ? trisula : '',
          catatan,
        });
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        const okMsg = 'Penugasan PJ departemen berhasil disimpan.';
        setActionAlert({ variant: 'success', message: okMsg });
        toast.success(okMsg);
        setCatatan('');
        router.refresh();
      } catch {
        const msg = 'Gagal menyimpan penugasan PJ. Periksa koneksi lalu coba lagi.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  function handleDelete(idPj: number) {
    setActionAlert(null);
    startTransition(async () => {
      try {
        const res = await deletePjAssignment(idPj);
        if (!res.ok) {
          setActionAlert({ variant: 'danger', message: res.error });
          toast.error(res.error);
          return;
        }
        toast.success('Penugasan PJ dihapus.');
        router.refresh();
      } catch {
        const msg = 'Gagal menghapus penugasan PJ.';
        setActionAlert({ variant: 'danger', message: msg });
        toast.error(msg);
      }
    });
  }

  const assignedDeptIds = new Set(
    assignments.map((a) => a.id_departemen).filter((v): v is number => v !== null),
  );
  const unassignedDepts = departments.filter((d) => !assignedDeptIds.has(d.id_departemen));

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

      {canManage ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-surface border border-border bg-surface-1 p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2 className="font-display text-base font-extrabold text-text">
              Tetapkan PJ Kompres
            </h2>
            <p className="text-xs text-muted">
              Setiap departemen dan Trisula memiliki PJ pendamping untuk program One Team–One
              Departement.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-4">
              <label htmlFor="pj-member" className="block text-xs font-bold text-text">
                Pengurus PJ
              </label>
              <Select
                id="pj-member"
                value={idPerisai}
                onChange={(e) => setIdPerisai(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id_perisai} value={m.id_perisai}>
                    {m.nama_lengkap} ({m.id_perisai})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-3">
              <label htmlFor="pj-type" className="block text-xs font-bold text-text">
                Jenis unit
              </label>
              <Select
                id="pj-type"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as 'departemen' | 'trisula')}
              >
                <option value="departemen">Departemen</option>
                <option value="trisula">Trisula</option>
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-5">
              {targetType === 'departemen' ? (
                <>
                  <label htmlFor="pj-dept" className="block text-xs font-bold text-text">
                    Departemen binaan
                  </label>
                  <Select
                    id="pj-dept"
                    value={idDepartemen}
                    onChange={(e) => setIdDepartemen(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d.id_departemen} value={String(d.id_departemen)}>
                        {d.nama_departemen} ({d.singkatan})
                      </option>
                    ))}
                  </Select>
                </>
              ) : (
                <>
                  <label htmlFor="pj-trisula" className="block text-xs font-bold text-text">
                    Unit Trisula
                  </label>
                  <Input
                    id="pj-trisula"
                    value={trisula}
                    onChange={(e) => setTrisula(e.target.value)}
                    placeholder="Contoh: Trisula — Sekretaris Umum"
                    required
                  />
                </>
              )}
            </div>

            <div className="space-y-1 sm:col-span-9">
              <label htmlFor="pj-catatan" className="block text-xs font-bold text-text">
                Catatan pendampingan (opsional)
              </label>
              <Input
                id="pj-catatan"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Fokus lomba atau jadwal koordinasi departemen."
              />
            </div>

            <div className="flex items-end sm:col-span-3">
              <Button type="submit" disabled={isPending} className="w-full">
                <IconPlus size={16} />
                <span>{isPending ? 'Menyimpan...' : 'Tambah PJ'}</span>
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {unassignedDepts.length > 0 ? (
        <div className="rounded-surface border border-accent-border bg-accent-subtle px-4 py-3 text-xs text-accent-text">
          Departemen yang belum memiliki PJ periode ini:{' '}
          <span className="font-bold">
            {unassignedDepts.map((d) => d.singkatan || d.nama_departemen).join(', ')}
          </span>
        </div>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-text">
          Daftar PJ aktif ({assignments.length})
        </h2>

        <div className="divide-y divide-border rounded-surface border border-border bg-surface-1">
          {pagedAssignments.items.length === 0 ? (
            <div className="flex items-center gap-3 p-6 text-sm text-muted">
              <IconUsers size={18} />
              <span>Belum ada penugasan PJ departemen pada periode ini.</span>
            </div>
          ) : (
            pagedAssignments.items.map((item) => (
              <div
                key={item.id_pj}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-base font-bold text-text">
                      {item.nama_departemen ?? item.trisula}
                    </p>
                    {item.id_departemen !== null ? (
                      <span className="rounded-chip border border-border bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-text tabular-nums">
                        {item.lomba_departemen} lomba tercatat
                      </span>
                    ) : (
                      <span className="rounded-chip border border-border bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-muted">
                        Trisula
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-text">
                    PJ: <span className="font-bold">{item.nama_pj}</span>{' '}
                    <span className="text-xs text-muted">({item.id_perisai})</span>
                  </p>
                  {item.catatan ? <p className="text-xs text-muted">{item.catatan}</p> : null}
                </div>

                {canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => handleDelete(item.id_pj)}
                  >
                    <IconTrash size={15} />
                    <span>Hapus</span>
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </div>

        <Pagination
          page={pagedAssignments.page}
          totalPages={pagedAssignments.totalPages}
          totalItems={pagedAssignments.total}
          pageSize={10}
          itemLabel="penugasan PJ"
          ariaLabel="Navigasi halaman daftar PJ"
          onPageChange={setPage}
        />
      </section>
    </div>
  );
}
