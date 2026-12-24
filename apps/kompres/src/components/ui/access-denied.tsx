import Link from 'next/link';
import { IconShieldAlert } from '@/components/icons';

interface AccessDeniedProps {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
}

export function AccessDenied({ title, description, backHref, backLabel }: AccessDeniedProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-md space-y-5 rounded-surface border border-border bg-surface-1 p-6">
        <div className="flex items-center gap-3 text-danger">
          <IconShieldAlert />
          <h1 className="font-display text-xl font-bold text-text">{title}</h1>
        </div>
        <p className="text-sm text-muted">{description}</p>
        <Link
          href={backHref}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-control bg-accent px-4 text-base font-bold text-on-accent transition-colors duration-150 hover:bg-accent-hover active:bg-accent-press"
        >
          {backLabel}
        </Link>
      </div>
    </main>
  );
}
