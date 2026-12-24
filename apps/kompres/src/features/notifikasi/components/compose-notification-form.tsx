'use client';

import { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconAlertTriangle } from '@/components/icons';
import {
  Button,
  FormField,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui';
import { composeNotification } from '../actions';
import type {
  ComposeMemberOption,
  ComposeParticipationOption,
} from '../queries';
import { parseExternalEmailList } from '../rules';
import {
  RECIPIENT_TARGET_LABELS,
  RECIPIENT_TARGET_TYPES,
  type RecipientTargetType,
} from '../schema';

interface ComposeNotificationFormProps {
  departments: Array<{ id_departemen: number; nama_departemen: string }>;
  members: ComposeMemberOption[];
  participations: ComposeParticipationOption[];
  problemEmails: string[];
}

export function ComposeNotificationForm({
  departments,
  members,
  participations,
  problemEmails,
}: ComposeNotificationFormProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [targetType, setTargetType] = useState<RecipientTargetType>('semua_pengurus');
  const [idDepartemen, setIdDepartemen] = useState(
    String(departments[0]?.id_departemen ?? ''),
  );
  const [idPartisipasi, setIdPartisipasi] = useState(
    String(participations[0]?.id_partisipasi ?? ''),
  );
  const [selectedPrns, setSelectedPrns] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [externalEmailsRaw, setExternalEmailsRaw] = useState('');
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const [tautan, setTautan] = useState('');
  const [jadwalKirim, setJadwalKirim] = useState('');

  const targetId = useId();
  const deptId = useId();
  const lombaId = useId();
  const memberSearchId = useId();
  const extId = useId();
  const judulId = useId();
  const isiId = useId();
  const tautanId = useId();
  const jadwalId = useId();

  const problemSet = useMemo(() => new Set(problemEmails), [problemEmails]);

  const preview = useMemo(() => {
    let internal: ComposeMemberOption[] = [];
    if (targetType === 'semua_pengurus') {
      internal = members;
    } else if (targetType === 'departemen') {
      const deptNum = Number.parseInt(idDepartemen, 10);
      internal = members.filter((m) => m.id_departemen === deptNum);
    } else if (targetType === 'peserta_lomba') {
      const partNum = Number.parseInt(idPartisipasi, 10);
      const found = participations.find((p) => p.id_partisipasi === partNum);
      const prnSet = new Set(found?.memberPrns ?? []);
      internal = members.filter((m) => prnSet.has(m.id_perisai));
    } else if (targetType === 'manual') {
      const prnSet = new Set(selectedPrns);
      internal = members.filter((m) => prnSet.has(m.id_perisai));
    }

    const ext = parseExternalEmailList(externalEmailsRaw);
    const problematicInternal = internal.filter((m) => !m.emailValid || m.emailProblematic);
    const problematicExternal = ext.valid.filter((e) => problemSet.has(e));
    const deliverableEmailCount =
      internal.length - problematicInternal.length + (ext.valid.length - problematicExternal.length);

    return {
      internalCount: internal.length,
      externalCount: ext.valid.length,
      invalidExternal: ext.invalid,
      problemCount: problematicInternal.length + problematicExternal.length,
      deliverableEmailCount,
    };
  }, [
    targetType,
    members,
    idDepartemen,
    idPartisipasi,
    participations,
    selectedPrns,
    externalEmailsRaw,
    problemSet,
  ]);

  const filteredManualMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.nama_lengkap.toLowerCase().includes(q) ||
        m.id_perisai.toLowerCase().includes(q) ||
        m.departemenNama.toLowerCase().includes(q),
    );
  }, [members, memberSearch]);

  function togglePrn(prn: string) {
    setSelectedPrns((prev) =>
      prev.includes(prn) ? prev.filter((p) => p !== prn) : [...prev, prn],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    setIsPending(true);
    try {
      const res = await composeNotification({
        target_type: targetType,
        id_departemen:
          targetType === 'departemen' ? Number.parseInt(idDepartemen, 10) || null : null,
        id_partisipasi:
          targetType === 'peserta_lomba' ? Number.parseInt(idPartisipasi, 10) || null : null,
        selected_prns: targetType === 'manual' ? selectedPrns : [],
        external_emails_raw: externalEmailsRaw,
        judul,
        isi,
        tautan,
        jadwal_kirim_wita: jadwalKirim,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(
        `Pesan dikirim ke ${res.data.portalCount} kotak masuk portal dan ${res.data.emailQueuedCount} antrean email.`,
      );
      router.push('/kompres/notifikasi');
    } finally {
      setIsPending(false);
    }
  }

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Kirim pesan"
        description="Pesan langsung masuk ke kotak masuk portal penerima internal dan dijadwalkan ke antrean email SMTP."
        backHref="/kompres/notifikasi"
        backLabel="Notifikasi keluar"
      />

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
        {error ? (
          <div
            role="alert"
            className="rounded-control border border-danger bg-surface-2 px-4 py-3 text-sm text-danger"
          >
            {error}
          </div>
        ) : null}

        <section className="space-y-4 rounded-surface border border-border bg-surface-1 p-5">
          <h2 className="font-display text-lg font-bold text-text">Penerima</h2>

          <FormField id={targetId} label="Kelompok penerima">
            <Select
              id={targetId}
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as RecipientTargetType)}
              disabled={isPending}
            >
              {RECIPIENT_TARGET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {RECIPIENT_TARGET_LABELS[t]}
                </option>
              ))}
            </Select>
          </FormField>

          {targetType === 'departemen' ? (
            <FormField id={deptId} label="Pilih departemen">
              <Select
                id={deptId}
                value={idDepartemen}
                onChange={(e) => setIdDepartemen(e.target.value)}
                disabled={isPending}
              >
                {departments.map((d) => (
                  <option key={d.id_departemen} value={String(d.id_departemen)}>
                    {d.nama_departemen}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}

          {targetType === 'peserta_lomba' ? (
            <FormField id={lombaId} label="Pilih lomba">
              <Select
                id={lombaId}
                value={idPartisipasi}
                onChange={(e) => setIdPartisipasi(e.target.value)}
                disabled={isPending}
              >
                {participations.length === 0 ? (
                  <option value="">Belum ada partisipasi lomba</option>
                ) : (
                  participations.map((p) => (
                    <option key={p.id_partisipasi} value={String(p.id_partisipasi)}>
                      {p.judul_kompetisi} ({p.tingkat})
                    </option>
                  ))
                )}
              </Select>
            </FormField>
          ) : null}

          {targetType === 'manual' ? (
            <div className="space-y-3">
              <FormField id={memberSearchId} label="Pilih anggota manual">
                <Input
                  id={memberSearchId}
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Cari nama, PRN, atau departemen"
                />
              </FormField>
              <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-control border border-border bg-surface-2">
                {filteredManualMembers.map((m) => {
                  const checked = selectedPrns.includes(m.id_perisai);
                  return (
                    <label
                      key={m.id_perisai}
                      className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-surface-3"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePrn(m.id_perisai)}
                          className="h-4 w-4 accent-accent"
                        />
                        <span className="truncate font-bold text-text">{m.nama_lengkap}</span>
                        <span className="shrink-0 text-xs text-muted">{m.departemenNama}</span>
                      </span>
                      {m.emailProblematic || !m.emailValid ? (
                        <span className="shrink-0 text-xs text-danger">Email bermasalah</span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <FormField
            id={extId}
            label="Tambahan alamat email luar"
            hint="Untuk mentor alumni atau rekan non-PERISAI. Pisahkan beberapa alamat dengan koma atau baris baru."
            optional
          >
            <Textarea
              id={extId}
              rows={2}
              value={externalEmailsRaw}
              onChange={(e) => setExternalEmailsRaw(e.target.value)}
              placeholder="mentor@contoh.id, rekan@contoh.id"
              disabled={isPending}
            />
          </FormField>

          {/* Pratinjau penerima */}
          <div className="space-y-2 rounded-control border border-border bg-surface-2 p-4 text-sm">
            <p className="text-xs font-bold text-muted">Pratinjau penerima</p>
            <div className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
              <span>
                Kotak masuk portal: <strong className="text-text">{preview.internalCount}</strong>
              </span>
              <span>
                Antrean email: <strong className="text-accent-text">{preview.deliverableEmailCount}</strong>
              </span>
              <span>
                Alamat luar: <strong className="text-text">{preview.externalCount}</strong>
              </span>
            </div>

            {preview.problemCount > 0 ? (
              <p className="flex items-start gap-2 text-xs text-danger">
                <IconAlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>
                  {preview.problemCount} penerima memiliki alamat email bermasalah/tidak valid dan
                  akan dilewati pengiriman email (pesan portal tetap diterima).
                </span>
              </p>
            ) : null}

            {preview.invalidExternal.length > 0 ? (
              <p className="text-xs text-danger">
                Format alamat luar tidak valid: {preview.invalidExternal.join(', ')}
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-4 rounded-surface border border-border bg-surface-1 p-5">
          <h2 className="font-display text-lg font-bold text-text">Isi pesan</h2>

          <FormField
            id={judulId}
            label="Judul pesan"
            hint="Subjek email otomatis diberi awalan [Kompres]."
          >
            <Input
              id={judulId}
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Pengingat batas pendaftaran PKM 2027"
              disabled={isPending}
              required
            />
          </FormField>

          <FormField
            id={isiId}
            label="Isi pesan (teks sederhana)"
            hint="Jangan menyertakan kata sandi, tautan login, atau catatan sensitif."
          >
            <Textarea
              id={isiId}
              rows={5}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder="Tuliskan inti pemberitahuan secara singkat dan jelas."
              disabled={isPending}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id={tautanId}
              label="Tautan tujuan"
              hint="Contoh: /peluang atau /lapor/baru"
              optional
            >
              <Input
                id={tautanId}
                value={tautan}
                onChange={(e) => setTautan(e.target.value)}
                placeholder="/peluang"
                disabled={isPending}
              />
            </FormField>

            <FormField
              id={jadwalId}
              label="Jadwal kirim email (WITA)"
              hint="Kosongkan untuk masuk antrean segera."
              optional
            >
              <Input
                id={jadwalId}
                type="datetime-local"
                value={jadwalKirim}
                onChange={(e) => setJadwalKirim(e.target.value)}
                disabled={isPending}
              />
            </FormField>
          </div>
        </section>

        <div className="flex items-center gap-3">
          <Button type="submit" variant="primary" size="lg" disabled={isPending}>
            {isPending ? 'Mengirim pesan...' : 'Kirim pesan'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={isPending}
            onClick={() => router.push('/kompres/notifikasi')}
          >
            Batal
          </Button>
        </div>
      </form>
    </main>
  );
}
