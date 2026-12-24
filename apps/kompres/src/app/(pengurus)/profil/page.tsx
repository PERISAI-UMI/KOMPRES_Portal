import Link from 'next/link';
import { IconExternalLink, IconFile } from '@/components/icons';
import {
  EmptyState,
  LombaRow,
  PageHeader,
  formatFileSize,
} from '@/components/ui';
import { STAGE_SHORT_LABELS } from '@/features/partisipasi/schema';
import { getMemberProfileData } from '@/features/poin/queries';
import { requirePermission } from '@/lib/auth/session';
import { formatIsoDateId } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Profil' };

const ROLE_LABELS: Record<string, string> = {
  KOMPRES_ADMIN: 'Admin Kompres',
  KOMPRES_PENGURUS: 'Pengurus',
  KOMPRES_PSDM: 'PSDM',
};

export default async function ProfilPage() {
  const session = await requirePermission('kompres:self:read');
  const profile = await getMemberProfileData(session.idPerisai);

  return (
    <main className="space-y-8 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Profil"
        description={
          profile?.periodeNama
            ? `${session.namaLengkap} (${session.idPerisai}) — Periode ${profile.periodeNama}`
            : `${session.namaLengkap} (${session.idPerisai})`
        }
      />

      {/* Data diri */}
      <section
        aria-label="Data diri pengurus"
        className="space-y-4 rounded-surface border border-border bg-surface-1 p-5"
      >
        <h2 className="font-display text-lg font-bold text-text">Data diri</h2>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Nama lengkap</dt>
            <dd className="font-bold text-text">{profile?.nama_lengkap ?? session.namaLengkap}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">ID PERISAI (PRN)</dt>
            <dd className="font-bold text-text tabular-nums">{session.idPerisai}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">NIM</dt>
            <dd className="font-bold text-text tabular-nums">{profile?.nim ?? '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Email</dt>
            <dd className="font-bold text-text">{profile?.email ?? session.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Departemen & jabatan</dt>
            <dd className="font-bold text-text">
              {profile?.departemen
                ? `${profile.jabatan ? `${profile.jabatan}, ` : ''}${profile.departemen}`
                : profile?.jabatan ?? 'Pengurus Inti'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Fakultas & program studi</dt>
            <dd className="font-bold text-text">
              {profile?.prodi
                ? `${profile.prodi}${profile.fakultas ? `, ${profile.fakultas}` : ''}`
                : '-'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Generasi & angkatan</dt>
            <dd className="font-bold text-text tabular-nums">
              {profile ? `Gen ${profile.gen}, Angkatan ${profile.angkatan}` : '-'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Peran di Portal Kompres</dt>
            <dd className="flex flex-wrap gap-1.5 pt-0.5">
              {session.roles.map((r) => (
                <span
                  key={r}
                  className="rounded-chip border border-border bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-text"
                >
                  {ROLE_LABELS[r] ?? r}
                </span>
              ))}
            </dd>
          </div>
        </dl>

        <p className="border-t border-border pt-3 text-xs text-muted">
          Alamat email dan data keanggotaan tidak dapat diubah dari Portal Kompres karena juga
          menjadi identitas masuk di Portal PSDM dan Sistem Informasi. Hubungi PSDM jika perlu
          pembaruan data.
        </p>
      </section>

      {/* Sertifikat terverifikasi */}
      <section aria-label="Sertifikat terverifikasi" className="space-y-3">
        <h2 className="font-display text-lg font-bold text-text">Sertifikat terverifikasi</h2>

        {!profile || profile.certificates.length === 0 ? (
          <EmptyState message="Belum ada sertifikat pemenang yang terverifikasi." />
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {profile.certificates.map((cert) => (
              <li
                key={cert.id_berkas}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border bg-surface-1 text-accent-text">
                    <IconFile />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-display text-base font-bold text-text">
                      {cert.judul_kompetisi}
                    </p>
                    <p className="text-xs text-muted">
                      {cert.peringkat} ({cert.tingkat}) — {formatIsoDateId(cert.tanggal)}
                    </p>
                    <p className="truncate text-xs text-muted tabular-nums">
                      {cert.media.nama_berkas} ({formatFileSize(cert.media.ukuran_byte)})
                    </p>
                  </div>
                </div>

                <a
                  href={cert.media.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-control border border-border bg-surface-2 px-4 text-sm font-bold text-text hover:border-border-strong"
                >
                  <IconExternalLink size={16} />
                  <span>Buka sertifikat</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Riwayat lomba */}
      <section aria-label="Riwayat lomba" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-text">Riwayat lomba</h2>
          <Link href="/lomba-saya" className="text-sm font-bold text-accent-text hover:underline">
            Lihat semua
          </Link>
        </div>

        {!profile || profile.participations.length === 0 ? (
          <EmptyState
            message="Belum ada lomba yang kamu laporkan. Laporkan lomba pertamamu."
            actionLabel="Lapor lomba"
            actionHref="/lapor/baru"
          />
        ) : (
          <div className="border-t border-border">
            {profile.participations.map((item) => (
              <LombaRow
                key={item.id_partisipasi}
                href={`/lomba-saya/${item.id_partisipasi}`}
                title={item.judul_kompetisi}
                organizer={item.penyelenggara}
                level={item.tingkat}
                category={item.kategoriLabel}
                stageLabel={STAGE_SHORT_LABELS[item.latestStage]}
                status={item.latestStatus}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
