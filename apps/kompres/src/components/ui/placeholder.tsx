// Sementara: dipakai oleh halaman yang belum dibangun. Hapus saat halamannya diisi.
export function Placeholder({ title, phase }: { title: string; phase: number }) {
  return (
    <main className="mx-auto max-w-[1120px] px-4 py-8">
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted">Belum dibangun (fase {phase}).</p>
    </main>
  );
}
