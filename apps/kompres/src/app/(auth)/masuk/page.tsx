import { redirect } from 'next/navigation';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { getCurrentSession, getDefaultHomePath } from '@/lib/auth/session';
import { LoginForm } from './login-form';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Masuk' };

export default async function MasukPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(getDefaultHomePath(session));
  }

  const turnstileEnabled = process.env.TURNSTILE_ENABLED?.trim().toLowerCase() === 'true';
  const turnstileSiteKey = turnstileEnabled
    ? (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? '')
    : '';

  return (
    <main className="relative flex min-h-dvh flex-col justify-center bg-bg px-4 py-12">
      <div className="fixed top-4 right-4 z-10">
        <ThemeToggle variant="icon" />
      </div>

      <div className="mx-auto w-full max-w-sm space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-accent-text">
            <span className="h-0.5 w-5 rounded-chip bg-accent" aria-hidden="true" />
            <span>Go Get Gold</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-text">
            Masuk ke Portal Kompres
          </h1>
          <p className="text-sm text-muted">
            Departemen Kompetisi dan Prestasi UKM PERISAI UMI
          </p>
        </header>

        <section
          aria-label="Formulir masuk"
          className="rounded-surface border border-border bg-surface-1 p-5 sm:p-6"
        >
          <LoginForm turnstileSiteKey={turnstileSiteKey} />
        </section>

        <p className="text-xs text-muted">
          Gunakan ID PERISAI atau email beserta kata sandi yang sama dengan Portal PSDM.
        </p>
      </div>
    </main>
  );
}
