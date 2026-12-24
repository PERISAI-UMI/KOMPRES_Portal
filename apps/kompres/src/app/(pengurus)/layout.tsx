import { redirect } from 'next/navigation';
import { hasPermission } from '@perisai/permissions';
import { AppShell } from '@/components/ui/app-shell';
import { getDefaultHomePath, requireSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function RuangPengurusLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  if (!hasPermission(session.permissions, 'kompres:self:read')) {
    redirect(getDefaultHomePath(session));
  }

  return (
    <AppShell session={session} area="pengurus">
      {children}
    </AppShell>
  );
}
