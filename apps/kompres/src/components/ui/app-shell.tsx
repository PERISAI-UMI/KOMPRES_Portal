'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { hasPermission } from '@perisai/permissions';
import {
  IconBell,
  IconCalendar,
  IconFile,
  IconHome,
  IconMedal,
  IconQueue,
  IconShieldAlert,
  IconTrophy,
  IconUser,
  IconUsers,
} from '@/components/icons';
import type { SessionUser } from '@/lib/auth/session';
import { cn } from '@/lib/cn';
import { LogoutButton } from './logout-button';
import { useLiveNotifications } from './notification-center';
import { ThemeToggle } from './theme-toggle';

type WorkspaceArea = 'pengurus' | 'kompres' | 'psdm';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  exact?: boolean;
}

const PENGURUS_BOTTOM_NAV: NavItem[] = [
  { href: '/', label: 'Beranda', icon: IconHome, exact: true },
  { href: '/peluang', label: 'Peluang', icon: IconTrophy },
  { href: '/lomba-saya', label: 'Lomba saya', icon: IconFile },
  { href: '/poin', label: 'Poin', icon: IconMedal },
];

const PENGURUS_EXTRA_NAV: NavItem[] = [
  { href: '/monev', label: 'Monev', icon: IconShieldAlert },
  { href: '/mentoring', label: 'Mentoring', icon: IconCalendar },
];

const KOMPRES_NAV: NavItem[] = [
  { href: '/kompres', label: 'Dasbor', icon: IconHome, exact: true },
  { href: '/kompres/verifikasi', label: 'Verifikasi', icon: IconQueue },
  { href: '/kompres/peluang', label: 'Peluang', icon: IconTrophy },
  { href: '/kompres/monev', label: 'Monev', icon: IconShieldAlert },
  { href: '/kompres/monev/rapor-merah', label: 'Rapor Merah', icon: IconFile },
  { href: '/kompres/pj-departemen', label: 'PJ Departemen', icon: IconUsers },
  { href: '/kompres/mentoring', label: 'Mentoring', icon: IconCalendar },
  { href: '/kompres/capaian', label: 'Capaian', icon: IconMedal },
  { href: '/kompres/kategori', label: 'Kategori', icon: IconFile },
  { href: '/kompres/notifikasi', label: 'Notifikasi', icon: IconBell },
];

const PSDM_NAV: NavItem[] = [
  { href: '/psdm/penetapan-poin', label: 'Penetapan poin', icon: IconMedal, exact: true },
];

function isActivePath(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PK';
  if (parts.length === 1) return (parts[0] ?? 'P').slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
}

function resolveTopbarLabel(pathname: string, area: WorkspaceArea): string {
  if (pathname === '/') return 'Beranda';
  if (pathname.startsWith('/lapor')) return 'Lapor lomba';
  if (pathname.startsWith('/lomba-saya')) return 'Lomba saya';
  if (pathname.startsWith('/peluang')) return 'Peluang lomba';
  if (pathname.startsWith('/poin')) return 'Poin & peringkat';
  if (pathname.startsWith('/monev')) return 'Monev';
  if (pathname.startsWith('/mentoring')) return 'Mentoring';
  if (pathname.startsWith('/notifikasi')) return 'Notifikasi';
  if (pathname.startsWith('/profil')) return 'Profil saya';
  if (pathname === '/kompres') return 'Dasbor Kompres';
  if (pathname.startsWith('/kompres/verifikasi')) return 'Antrean verifikasi';
  if (pathname.startsWith('/kompres/peluang')) return 'Kelola peluang';
  if (pathname.startsWith('/kompres/monev/rapor-merah')) return 'Rapor Merah';
  if (pathname.startsWith('/kompres/monev')) return 'Kelola monev';
  if (pathname.startsWith('/kompres/pj-departemen')) return 'PJ per departemen';
  if (pathname.startsWith('/kompres/mentoring')) return 'Kelola mentoring';
  if (pathname.startsWith('/kompres/capaian')) return 'Katalog capaian';
  if (pathname.startsWith('/kompres/kategori')) return 'Kategori lomba';
  if (pathname.startsWith('/kompres/notifikasi')) return 'Notifikasi keluar';
  if (pathname.startsWith('/psdm/penetapan-poin')) return 'Penetapan poin';
  if (area === 'kompres') return 'Ruang Kompres';
  if (area === 'psdm') return 'Ruang PSDM';
  return 'Portal Kompres';
}

interface AppShellProps {
  session: SessionUser;
  area: WorkspaceArea;
  children: React.ReactNode;
}

export function AppShell({ session, area, children }: AppShellProps) {
  const pathname = usePathname();
  const canPengurus = hasPermission(session.permissions, 'kompres:self:read');
  const canKompres = session.isKompresAdmin && hasPermission(session.permissions, 'kompres:verify');
  const canPsdm = hasPermission(session.permissions, 'kompres:points:set');
  const unreadCount = useLiveNotifications(canPengurus);
  const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  const navItems =
    area === 'kompres' ? KOMPRES_NAV : area === 'psdm' ? PSDM_NAV : PENGURUS_BOTTOM_NAV;
  const sidebarNavItems =
    area === 'pengurus' ? [...PENGURUS_BOTTOM_NAV, ...PENGURUS_EXTRA_NAV] : navItems;

  const mobileBarItems = navItems.slice(0, 4);
  const activeMobileIdx = mobileBarItems.findIndex((item) => isActivePath(pathname, item));
  const hasActiveMobileTab = activeMobileIdx >= 0;
  const mobileSlotCount = Math.max(1, mobileBarItems.length);
  const orbLeftPercent = hasActiveMobileTab
    ? ((activeMobileIdx + 0.5) / mobileSlotCount) * 100
    : 50;

  const areaSpaces = [
    canPengurus ? { id: 'pengurus' as const, href: '/', label: 'Pengurus' } : null,
    canKompres ? { id: 'kompres' as const, href: '/kompres', label: 'Kompres' } : null,
    canPsdm ? { id: 'psdm' as const, href: '/psdm/penetapan-poin', label: 'PSDM' } : null,
  ].filter((item): item is { id: WorkspaceArea; href: string; label: string } => item !== null);

  const initials = getInitials(session.namaLengkap);
  const topbarLabel = resolveTopbarLabel(pathname, area);

  return (
    <div className="min-h-dvh bg-bg text-text lg:flex">
      {/* Sidebar desktop bergaya bersih dengan indikator garis tepi kiri */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-border bg-surface-1 py-5 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="space-y-6">
          {/* Logo / identitas portal */}
          <div className="flex items-center gap-2.5 px-5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-accent font-display text-sm font-extrabold text-on-accent">
              PK
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-extrabold tracking-tight text-text">
                Perisai Kompres
              </p>
              <p className="truncate text-xs text-muted">UKM PERISAI UMI</p>
            </div>
          </div>

          {areaSpaces.length > 1 ? (
            <div className="px-4">
              <nav
                aria-label="Pindah ruang"
                className="grid grid-flow-col gap-1 rounded-control border border-border bg-bg p-1"
              >
                {areaSpaces.map((space) => (
                  <Link
                    key={space.id}
                    href={space.href}
                    className={cn(
                      'flex min-h-8 items-center justify-center rounded-control px-2 text-xs font-bold transition-colors duration-150',
                      area === space.id
                        ? 'border border-border-strong bg-surface-1 text-text'
                        : 'border border-bg text-muted hover:text-text',
                    )}
                  >
                    {space.label}
                  </Link>
                ))}
              </nav>
            </div>
          ) : null}

          <nav aria-label="Navigasi utama" className="space-y-1">
            {sidebarNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-10 items-center gap-3 px-5 text-sm font-bold transition-colors duration-150 active:scale-[0.99]',
                    active ? 'text-accent-text' : 'text-muted hover:bg-surface-2 hover:text-text',
                  )}
                >
                  {active ? (
                    <span
                      className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-chip bg-accent"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="shrink-0">
                    <Icon size={18} />
                  </span>
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}

            {area === 'pengurus' ? (
              <>
                <Link
                  href="/notifikasi"
                  aria-current={pathname === '/notifikasi' ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-10 items-center gap-3 px-5 text-sm font-bold transition-colors duration-150 active:scale-[0.99]',
                    pathname === '/notifikasi'
                      ? 'text-accent-text'
                      : 'text-muted hover:bg-surface-2 hover:text-text',
                  )}
                >
                  {pathname === '/notifikasi' ? (
                    <span
                      className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-chip bg-accent"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="shrink-0">
                    <IconBell size={18} />
                  </span>
                  <span className="flex-1">Notifikasi</span>
                  {unreadCount > 0 ? (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-chip bg-accent px-1.5 py-0.5 text-xs font-extrabold text-on-accent tabular-nums">
                      {unreadLabel}
                    </span>
                  ) : null}
                </Link>
                <Link
                  href="/profil"
                  aria-current={pathname === '/profil' ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-10 items-center gap-3 px-5 text-sm font-bold transition-colors duration-150 active:scale-[0.99]',
                    pathname === '/profil'
                      ? 'text-accent-text'
                      : 'text-muted hover:bg-surface-2 hover:text-text',
                  )}
                >
                  {pathname === '/profil' ? (
                    <span
                      className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-chip bg-accent"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="shrink-0">
                    <IconUser size={18} />
                  </span>
                  <span>Profil</span>
                </Link>
              </>
            ) : null}
          </nav>
        </div>

        <div className="border-t border-border px-4 pt-4">
          <LogoutButton />
        </div>
      </aside>

      {/* Konten utama */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* Top bar desktop bersih */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-border bg-surface-1 px-8 lg:flex">
          <div className="flex min-w-0 items-center gap-3">
            <p className="truncate font-display text-lg font-bold tracking-tight text-text">
              {topbarLabel}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {canPengurus ? (
              <Link
                href="/notifikasi"
                aria-label={
                  unreadCount > 0
                    ? `Kotak masuk notifikasi (${unreadCount} belum dibaca)`
                    : 'Kotak masuk notifikasi'
                }
                className="relative flex h-10 w-10 items-center justify-center rounded-chip border border-border bg-bg text-muted transition-colors duration-150 hover:border-border-strong hover:text-text"
              >
                <IconBell size={17} />
                {unreadCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-chip border-2 border-surface-1 bg-accent px-1 text-xs leading-none font-extrabold text-on-accent tabular-nums"
                  >
                    {unreadLabel}
                  </span>
                ) : null}
              </Link>
            ) : null}

            <ThemeToggle variant="icon" className="rounded-chip bg-bg" />

            <Link
              href={canPengurus ? '/profil' : '/kompres'}
              className="flex items-center gap-2.5 rounded-chip border border-border bg-bg py-1 pr-3 pl-1 transition-colors duration-150 hover:border-border-strong"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-chip bg-accent-subtle font-display text-xs font-extrabold text-accent-text">
                {initials}
              </span>
              <span className="hidden max-w-36 truncate text-xs font-bold text-text xl:inline">
                {session.namaLengkap}
              </span>
            </Link>
          </div>
        </header>

        {/* Header HP bersih */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-surface-1 px-4 py-3 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-accent font-display text-xs font-extrabold text-on-accent">
              PK
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-extrabold text-text">
                {area === 'kompres'
                  ? 'Ruang Kompres'
                  : area === 'psdm'
                    ? 'Ruang PSDM'
                    : 'Perisai Kompres'}
              </p>
              <p className="truncate text-xs text-muted">{session.namaLengkap}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {areaSpaces.length > 1 ? (
              <div className="flex items-center gap-1">
                {areaSpaces
                  .filter((s) => s.id !== area)
                  .map((s) => (
                    <Link
                      key={s.id}
                      href={s.href}
                      className="inline-flex min-h-9 items-center rounded-chip border border-border bg-bg px-3 text-xs font-bold text-text transition-colors duration-150 hover:border-border-strong"
                    >
                      {s.label}
                    </Link>
                  ))}
              </div>
            ) : null}
            {area === 'pengurus' || area === 'kompres' ? (
              <Link
                href={area === 'kompres' ? '/kompres/notifikasi' : '/notifikasi'}
                aria-label={
                  area === 'kompres'
                    ? 'Notifikasi keluar'
                    : unreadCount > 0
                      ? `Kotak masuk notifikasi (${unreadCount} belum dibaca)`
                      : 'Kotak masuk notifikasi'
                }
                className="relative flex h-9 w-9 items-center justify-center rounded-chip border border-border bg-bg text-muted transition-colors duration-150 hover:border-border-strong hover:text-text"
              >
                <IconBell size={16} />
                {area === 'pengurus' && unreadCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-chip border-2 border-surface-1 bg-accent px-1 text-xs leading-none font-extrabold text-on-accent tabular-nums"
                  >
                    {unreadLabel}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <ThemeToggle variant="icon" className="h-9 w-9 rounded-chip bg-bg" />
            {area === 'pengurus' ? (
              <Link
                href="/profil"
                className="flex h-9 w-9 items-center justify-center rounded-chip border border-border bg-accent-subtle font-display text-xs font-extrabold text-accent-text"
              >
                <span className="sr-only">Profil saya</span>
                <span aria-hidden="true">{initials}</span>
              </Link>
            ) : null}
            <LogoutButton compact />
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1140px] flex-1 pb-28 lg:pb-10">{children}</div>

        {/* Bottom Navigation Bar HP dengan animasi bola meluncur (sliding floating orb) */}
        <nav
          aria-label="Navigasi bawah"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-1 lg:hidden"
        >
          <div className="relative mx-auto max-w-md">
            {/* Bola emas meluncur halus ke tab aktif saat ditekan */}
            {hasActiveMobileTab ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-5 z-10 h-12 w-12 -translate-x-1/2 rounded-chip border-4 border-bg bg-accent transition-[left] duration-300 ease-[var(--ease-out-soft)]"
                style={{ left: `${orbLeftPercent}%` }}
              />
            ) : null}

            <ul
              className="relative z-20 grid h-16"
              style={{ gridTemplateColumns: `repeat(${mobileSlotCount}, minmax(0, 1fr))` }}
            >
              {mobileBarItems.map((item) => {
                const Icon = item.icon;
                const active = isActivePath(pathname, item);
                return (
                  <li key={item.href} className="relative h-full">
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className="relative flex h-full flex-col items-center justify-end px-1 pb-2 active:scale-95"
                    >
                      <span
                        className={cn(
                          'absolute left-1/2 flex -translate-x-1/2 items-center justify-center transition-[top,color] duration-300 ease-[var(--ease-out-soft)]',
                          active
                            ? '-top-5 h-12 w-12 text-on-accent'
                            : 'top-1.5 h-9 w-9 text-muted',
                        )}
                      >
                        <Icon size={19} />
                      </span>
                      <span
                        className={cn(
                          'truncate text-xs leading-none transition-colors duration-200',
                          active ? 'font-bold text-accent-text' : 'text-muted',
                        )}
                      >
                        {item.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>
    </div>
  );
}
