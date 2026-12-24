'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconAlertTriangle, IconTrash } from '@/components/icons';
import {
  BottomSheet,
  Button,
  FileUploader,
  FormField,
  Input,
  PageHeader,
  Select,
  Textarea,
  type UploadedMediaItem,
} from '@/components/ui';
import { deleteOpportunity, saveOpportunity } from '../actions';
import {
  COMPETITION_SCALES,
  OPPORTUNITY_STATUSES,
  OPPORTUNITY_STATUS_LABELS,
  OPPORTUNITY_TYPES,
  OPPORTUNITY_TYPE_LABELS,
  PARTICIPANT_TYPES,
  PARTICIPANT_TYPE_LABELS,
  type CompetitionScale,
  type OpportunityStatus,
  type OpportunityType,
  type ParticipantType,
} from '../schema';
import { CopyWhatsAppButton } from './copy-wa-button';

export interface OpportunityFormInitialData {
  id_kompetisi: number;
  updated_at: number;
  nama_kompetisi: string;
  slug: string;
  penyelenggara: string;
  tipe: string;
  id_kategori: number | null;
  kategori: string;
  tingkat: string;
  jenis_peserta: string | null;
  deadline_date: string;
  tanggal_pelaksanaan: string;
  deskripsi: string;
  link_pendaftaran: string;
  link_panduan: string;
  link_poster: string;
  status: string;
  participationCount: number;
}

interface OpportunityFormProps {
  categories: Array<{ id_kategori: number; nama_kategori: string }>;
  initial?: OpportunityFormInitialData;
  canDelete?: boolean;
  waText?: string;
}

export function OpportunityForm({
  categories,
  initial,
  canDelete = false,
  waText,
}: OpportunityFormProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const initialTipe: OpportunityType = (OPPORTUNITY_TYPES as readonly string[]).includes(
    initial?.tipe ?? '',
  )
    ? (initial!.tipe as OpportunityType)
    : 'lomba';

  const initialTingkat: CompetitionScale = (COMPETITION_SCALES as readonly string[]).includes(
    initial?.tingkat ?? '',
  )
    ? (initial!.tingkat as CompetitionScale)
    : 'Nasional';

  const initialStatus: OpportunityStatus = (OPPORTUNITY_STATUSES as readonly string[]).includes(
    initial?.status ?? '',
  )
    ? (initial!.status as OpportunityStatus)
    : 'published';

  const [namaKompetisi, setNamaKompetisi] = useState(initial?.nama_kompetisi ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [penyelenggara, setPenyelenggara] = useState(initial?.penyelenggara ?? '');
  const [tipe, setTipe] = useState<OpportunityType>(initialTipe);
  const [idKategori, setIdKategori] = useState(
    initial?.id_kategori ? String(initial.id_kategori) : String(categories[0]?.id_kategori ?? ''),
  );
  const [tingkat, setTingkat] = useState<CompetitionScale>(initialTingkat);
  const [jenisPeserta, setJenisPeserta] = useState<string>(initial?.jenis_peserta ?? '');
  const [deadlineDate, setDeadlineDate] = useState(initial?.deadline_date ?? '');
  const [tanggalPelaksanaan, setTanggalPelaksanaan] = useState(
    initial?.tanggal_pelaksanaan ?? '',
  );
  const [deskripsi, setDeskripsi] = useState(initial?.deskripsi ?? '');
  const [linkPendaftaran, setLinkPendaftaran] = useState(initial?.link_pendaftaran ?? '');
  const [linkPanduan, setLinkPanduan] = useState(initial?.link_panduan ?? '');
  const [status, setStatus] = useState<OpportunityStatus>(initialStatus);

  const [posterItems, setPosterItems] = useState<UploadedMediaItem[]>(
    initial?.link_poster
      ? [
          {
            id_media: 'existing-poster',
            nama_berkas: 'Poster saat ini',
            url: initial.link_poster,
            tipe_mime: 'image/webp',
            ukuran_byte: 0,
          },
        ]
      : [],
  );

  const namaId = useId();
  const slugId = useId();
  const penyelenggaraId = useId();
  const tipeId = useId();
  const kategoriId = useId();
  const tingkatId = useId();
  const pesertaId = useId();
  const deadlineId = useId();
  const pelaksanaanId = useId();
  const deskripsiId = useId();
  const daftarId = useId();
  const panduanId = useId();
  const statusId = useId();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsedKategori = Number.parseInt(idKategori, 10);
    if (!parsedKategori) {
      setError('Pilih kategori lomba terlebih dahulu.');
      return;
    }

    const posterUrl = posterItems[0]?.url ?? '';

    setIsPending(true);
    try {
      const res = await saveOpportunity({
        id_kompetisi: initial?.id_kompetisi,
        expected_updated_at: initial?.updated_at,
        nama_kompetisi: namaKompetisi,
        slug,
        penyelenggara,
        tipe,
        id_kategori: parsedKategori,
        tingkat,
        jenis_peserta: jenisPeserta ? (jenisPeserta as ParticipantType) : null,
        deadline_date: deadlineDate,
        tanggal_pelaksanaan: tanggalPelaksanaan,
        deskripsi,
        link_pendaftaran: linkPendaftaran,
        link_panduan: linkPanduan,
        link_poster: posterUrl,
        status,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(initial ? 'Perubahan peluang disimpan.' : 'Peluang baru diterbitkan.');
      router.push('/kompres/peluang');
    } finally {
      setIsPending(false);
    }
  }

  async function handleDelete() {
    if (!initial) return;
    setIsPending(true);
    try {
      const res = await deleteOpportunity(initial.id_kompetisi);
      if (!res.ok) {
        toast.error(res.error);
        setDeleteOpen(false);
        return;
      }
      toast.success('Peluang dihapus.');
      router.push('/kompres/peluang');
    } finally {
      setIsPending(false);
    }
  }

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title={initial ? 'Ubah peluang lomba' : 'Tambah peluang lomba'}
        description={
          initial
            ? 'Peluang yang diterbitkan langsung tampil di Portal Kompres dan web Sistem Informasi.'
            : 'Bagikan info lomba, beasiswa, atau seminar ke seluruh pengurus dan web Sistem Informasi.'
        }
        backHref="/kompres/peluang"
        backLabel="Kelola peluang"
        action={waText ? <CopyWhatsAppButton text={waText} size="lg" /> : undefined}
      />

      {initial && initial.id_kategori === null ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-surface border border-accent-border bg-accent-subtle px-4 py-3 text-sm text-text"
        >
          <IconAlertTriangle size={18} className="mt-0.5 shrink-0 text-accent-text" />
          <p>
            Peluang ini diinput dari Sistem Informasi tanpa kategori master (kategori lama:{' '}
            <strong>{initial.kategori}</strong>). Pilih kategori baku di bawah agar pelaporan
            terpetakan dengan rapi.
          </p>
        </div>
      ) : null}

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
          <h2 className="font-display text-lg font-bold text-text">Informasi utama</h2>

          <FormField id={namaId} label="Nama kompetisi atau peluang">
            <Input
              id={namaId}
              value={namaKompetisi}
              onChange={(e) => setNamaKompetisi(e.target.value)}
              placeholder="Contoh: LKTIN Nasional Universitas Indonesia 2027"
              disabled={isPending}
              required
            />
          </FormField>

          <FormField
            id={slugId}
            label="Slug tautan"
            hint="Kosongkan agar dibuat otomatis dan unik dari nama kompetisi."
            optional
          >
            <Input
              id={slugId}
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              placeholder="lktin-nasional-ui-2027"
              disabled={isPending}
            />
          </FormField>

          <FormField id={penyelenggaraId} label="Penyelenggara">
            <Input
              id={penyelenggaraId}
              value={penyelenggara}
              onChange={(e) => setPenyelenggara(e.target.value)}
              placeholder="Contoh: BEM Fakultas Teknik UI"
              disabled={isPending}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id={tipeId} label="Tipe peluang">
              <Select
                id={tipeId}
                value={tipe}
                onChange={(e) => setTipe(e.target.value as OpportunityType)}
                disabled={isPending}
              >
                {OPPORTUNITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {OPPORTUNITY_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id={kategoriId} label="Kategori lomba">
              <Select
                id={kategoriId}
                value={idKategori}
                onChange={(e) => setIdKategori(e.target.value)}
                disabled={isPending}
                required
              >
                <option value="">Pilih kategori</option>
                {categories.map((cat) => (
                  <option key={cat.id_kategori} value={String(cat.id_kategori)}>
                    {cat.nama_kategori}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id={tingkatId} label="Tingkat">
              <Select
                id={tingkatId}
                value={tingkat}
                onChange={(e) => setTingkat(e.target.value as CompetitionScale)}
                disabled={isPending}
              >
                {COMPETITION_SCALES.map((scale) => (
                  <option key={scale} value={scale}>
                    {scale}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id={pesertaId} label="Jenis peserta" optional>
              <Select
                id={pesertaId}
                value={jenisPeserta}
                onChange={(e) => setJenisPeserta(e.target.value)}
                disabled={isPending}
              >
                <option value="">Belum ditentukan</option>
                {PARTICIPANT_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {PARTICIPANT_TYPE_LABELS[p]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id={deadlineId}
              label="Batas pendaftaran (WITA)"
              hint="Status buka/tutup dihitung otomatis hingga 23:59 WITA."
            >
              <Input
                id={deadlineId}
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                disabled={isPending}
                required
              />
            </FormField>

            <FormField
              id={pelaksanaanId}
              label="Tanggal pelaksanaan"
              hint="Teks bebas, mis. 12-14 Maret 2027"
              optional
            >
              <Input
                id={pelaksanaanId}
                value={tanggalPelaksanaan}
                onChange={(e) => setTanggalPelaksanaan(e.target.value)}
                placeholder="12-14 Maret 2027"
                disabled={isPending}
              />
            </FormField>
          </div>

          <FormField id={deskripsiId} label="Deskripsi dan ketentuan">
            <Textarea
              id={deskripsiId}
              rows={5}
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Tuliskan tema, syarat peserta, biaya pendaftaran, dan catatan penting lainnya."
              disabled={isPending}
              required
            />
          </FormField>
        </section>

        <section className="space-y-4 rounded-surface border border-border bg-surface-1 p-5">
          <h2 className="font-display text-lg font-bold text-text">Tautan, poster, dan publikasi</h2>

          <FormField id={daftarId} label="Tautan pendaftaran" optional>
            <Input
              id={daftarId}
              type="url"
              value={linkPendaftaran}
              onChange={(e) => setLinkPendaftaran(e.target.value)}
              placeholder="https://..."
              disabled={isPending}
            />
          </FormField>

          <FormField id={panduanId} label="Tautan buku panduan" optional>
            <Input
              id={panduanId}
              type="url"
              value={linkPanduan}
              onChange={(e) => setLinkPanduan(e.target.value)}
              placeholder="https://..."
              disabled={isPending}
            />
          </FormField>

          <FileUploader
            label="Poster peluang"
            hint="Disimpan sebagai berkas publik (maks 10 MB, otomatis dikompres WebP)."
            value={posterItems}
            onChange={setPosterItems}
            onUploadingChange={setUploadingPoster}
            maxFiles={1}
            visibility="publik"
            imagesOnly
          />

          <FormField id={statusId} label="Status publikasi">
            <Select
              id={statusId}
              value={status}
              onChange={(e) => setStatus(e.target.value as OpportunityStatus)}
              disabled={isPending}
            >
              {OPPORTUNITY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {OPPORTUNITY_STATUS_LABELS[st]}
                </option>
              ))}
            </Select>
          </FormField>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isPending || uploadingPoster}
            >
              {uploadingPoster
                ? 'Menunggu unggahan poster...'
                : isPending
                  ? 'Menyimpan...'
                  : initial
                    ? 'Simpan perubahan'
                    : 'Terbitkan peluang'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isPending}
              onClick={() => router.push('/kompres/peluang')}
            >
              Batal
            </Button>
          </div>

          {initial && canDelete ? (
            <Button
              type="button"
              variant="danger"
              size="md"
              disabled={isPending}
              onClick={() => setDeleteOpen(true)}
            >
              <IconTrash size={16} />
              <span>Hapus peluang</span>
            </Button>
          ) : null}
        </div>
      </form>

      {initial && canDelete ? (
        <BottomSheet
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Hapus peluang lomba"
          description="Tindakan ini menghapus data peluang dari Portal Kompres dan Sistem Informasi."
        >
          <div className="space-y-4">
            {initial.participationCount > 0 ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-control border border-danger bg-surface-1 p-3 text-sm text-danger"
              >
                <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
                <p>
                  Peluang ini sudah dirujuk oleh <strong>{initial.participationCount} laporan</strong>{' '}
                  pengurus. Jika dihapus, tautan ke peluang menjadi kosong tetapi data judul dan
                  poin laporan pengurus tetap utuh.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted">
                Yakin ingin menghapus <strong>{initial.nama_kompetisi}</strong>?
              </p>
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={isPending}
                onClick={() => setDeleteOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                size="lg"
                fullWidth
                disabled={isPending}
                onClick={handleDelete}
              >
                {isPending ? 'Menghapus...' : 'Ya, hapus peluang'}
              </Button>
            </div>
          </div>
        </BottomSheet>
      ) : null}
    </main>
  );
}
