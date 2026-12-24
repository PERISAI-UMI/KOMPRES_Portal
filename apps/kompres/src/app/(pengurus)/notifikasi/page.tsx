import { InboxList } from '@/features/notifikasi/components/inbox-list';
import { listUserPortalNotifications } from '@/features/notifikasi/queries';
import { requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifikasi' };

export default async function NotifikasiPage() {
  const session = await requirePermission('kompres:self:read');
  const { items, unreadCount } = await listUserPortalNotifications(session.idPerisai);
  return <InboxList items={items} unreadCount={unreadCount} />;
}
