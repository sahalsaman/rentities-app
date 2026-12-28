'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { BarChart3, Bell, Building2, ChevronDown, CreditCard, LayoutDashboard, LogOut, Menu, MessageSquareText, ReceiptIndianRupee, Tags, UserRound, Users, X } from 'lucide-react';
import { app_config } from "@/app/app-config";
import { UserRoles } from '@/utils/contants';
import { isActivePath, type NavItem } from '@/components/layout/mobile-tab-bar';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ADMIN_SECTIONS, NEW_ITEMS_EVENT, type AdminSection, type NewItemCounts } from '@/lib/admin-new-items';

const navigation: NavItem[] = [
  { title: 'Overview', path: '/admin/dashboard', icon: LayoutDashboard },
  { title: 'Businesses', path: '/admin/business', icon: Building2 },
  { title: 'Properties', path: '/admin/properties', icon: BarChart3 },
  { title: 'Users', path: '/admin/users', icon: Users },
  { title: 'Pricing', path: '/admin/pricing', icon: ReceiptIndianRupee },
  { title: 'Subscription invoices', path: '/admin/payments', icon: CreditCard },
  { title: 'Enquiries', path: '/admin/enquiries', icon: MessageSquareText },
  { title: 'Leads', path: '/admin/leads', icon: Tags },
  { title: 'Notifications', path: '/admin/notifications', icon: Bell },
];

const sectionFor = (path: string) => (Object.keys(ADMIN_SECTIONS) as AdminSection[]).find((key) => ADMIN_SECTIONS[key] === path);

/** SaaS admin console. data-theme="admin" switches every token to black and white. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<any>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [newItems, setNewItems] = useState<NewItemCounts>({});

  // Unread admin notifications for the header bell; refreshed on navigation and when the list changes.
  useEffect(() => {
    const load = () =>
      fetch('/api/admin/notifications', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setUnread(d.unread || 0))
        .catch(() => {});
    load();
    window.addEventListener('admin-notifications-changed', load);
    return () => window.removeEventListener('admin-notifications-changed', load);
  }, [pathname]);

  // Records not seen yet, per list; refreshed on navigation, after a list is opened and when the admin comes back to the tab.
  useEffect(() => {
    let latest = 0;
    const load = () => {
      const request = ++latest;
      fetch('/api/admin/new-items', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        // Skip an answer that a newer request has overtaken.
        .then((d) => d && request === latest && setNewItems(d.counts || {}))
        .catch(() => {});
    };
    load();
    window.addEventListener(NEW_ITEMS_EVENT, load);
    window.addEventListener('focus', load);
    return () => {
      latest = -1;
      window.removeEventListener(NEW_ITEMS_EVENT, load);
      window.removeEventListener('focus', load);
    };
  }, [pathname]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await fetch('/api/me', { credentials: 'include' });
        if (response.status === 401 || response.status === 403) return router.replace('/auth/admin-login');
        if (!response.ok) return;
        const data = await response.json();
        if (data.role !== UserRoles.ADMIN) return router.replace('/');
        setUser(data);
      } catch (error) {
        console.error('Unable to restore admin session:', error);
      }
    };
    fetchUser();
  }, [router]);

  // Close the drawer and menus whenever the route changes.
  useEffect(() => { setMobileOpen(false); setProfileOpen(false); }, [pathname]);

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/auth/admin-login');
    router.refresh();
  };

  const name = user?.firstName || 'Administrator';
  const pageTitle = navigation.find((item) => isActivePath(pathname, item.path))?.title || 'Admin';

  const sidebar = (
    <div className="flex h-full flex-col bg-ink text-white">
      <Link href="/admin/dashboard" className="flex items-center gap-3 px-6 py-6">
        <Image src={app_config.LOGO_WITH_NAME} alt="Rentities" height={30} className="brightness-0 invert" />
      </Link>
      <p className="px-6 pb-2 text-xs font-medium text-white/50">Admin console</p>
      <nav className="flex-1 space-y-0.5 px-3" aria-label="Admin">
        {navigation.map(({ title, path, icon: Icon }) => {
          const active = isActivePath(pathname, path);
          const section = sectionFor(path);
          const newCount = (section && newItems[section]) || 0;
          return (
            <Link
              key={path}
              href={path}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                active ? 'bg-card text-ink' : 'text-white/70 hover:bg-card/10 hover:text-white'
              )}
            >
              <Icon size={18} />
              {title}
              {newCount > 0 && (
                <span
                  aria-label={`${newCount} new`}
                  className={cn(
                    'ml-auto grid min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold leading-5',
                    active ? 'bg-ink text-white' : 'bg-card text-ink'
                  )}
                >
                  {newCount > 99 ? '99+' : newCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <Link href="/admin/profile" className="m-3 flex items-center gap-3 rounded-lg border border-white/10 p-2.5 hover:bg-card/10">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-sm font-bold text-ink">{initials(name, 'A')}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block truncate text-xs text-white/50">{user?.email || 'Platform admin'}</span>
        </span>
      </Link>
    </div>
  );

  return (
    <div data-theme="admin" className="min-h-dvh bg-canvas text-foreground lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:block">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <aside className="w-72 max-w-[85vw]">{sidebar}</aside>
          <button aria-label="Close navigation" className="flex-1 bg-ink/50" onClick={() => setMobileOpen(false)}>
            <X className="ml-auto mr-4 text-white" />
          </button>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-2">
            <button aria-label="Open navigation" className="grid size-10 place-items-center rounded-lg hover:bg-muted lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu size={20} />
            </button>
            <h1 className="text-lg font-bold">{pageTitle}</h1>
          </div>
          <div className="relative flex items-center gap-2">
            <Link href="/admin/notifications" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative grid size-10 place-items-center rounded-lg hover:bg-muted">
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-foreground px-1 text-[10px] font-bold leading-4 text-background">{unread > 9 ? '9+' : unread}</span>
              )}
            </Link>
            <button
              onClick={() => setProfileOpen((open) => !open)}
              aria-expanded={profileOpen}
              className="flex items-center gap-2 rounded-lg border border-border py-1.5 pl-1.5 pr-2 hover:bg-muted"
            >
              <span className="grid size-8 place-items-center rounded-md bg-ink text-xs font-bold text-white">{initials(name, 'A')}</span>
              <span className="hidden text-sm font-semibold sm:block">{name}</span>
              <ChevronDown size={16} className="text-muted-foreground" />
            </button>
            {profileOpen && (
              <div className="absolute right-0 top-full mt-2 w-48 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-raised">
                <Link href="/admin/profile" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted"><UserRound size={16} /> Profile</Link>
                <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted"><LogOut size={16} /> Sign out</button>
              </div>
            )}
          </div>
        </header>
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
