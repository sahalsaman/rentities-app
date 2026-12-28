'use client';
import { formatDate } from '@/lib/format';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { User as UserIcon, Home, Bell, Users, ReceiptText, BriefcaseBusiness, DoorOpen } from 'lucide-react';
import { DesktopNav, MobileTabBar, type NavItem } from '@/components/layout/mobile-tab-bar';
import { initials } from '@/lib/format';

import localStorageServiceSelectedOptions from '@/utils/localStorageHandler';
import Image from 'next/image';
import { apiFetch } from '@/lib/api';
import { IProperty } from '../types';
import { PropertyStatus, SubscritptionStatus, UserRoles } from '@/utils/contants';
import SubscriptionPlan from './subscription-plan/page';
import { Button } from '@/components/ui/button';
import ModuleLocked from "@/components/ModuleLocked";
import { PageSkeleton } from "@/components/Loader";
import { usePlanAccess } from "@/hooks/use-plan-access";
import { MODULE_PAGES } from "@/lib/plan-modules";
import { app_config } from "@/app/app-config";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const navItems: NavItem[] = [
  { title: 'Home', path: '/business/dashboard', icon: Home },
  { title: 'Invoices', path: '/business/invoices', icon: ReceiptText },
  { title: 'Units', path: '/business/units', icon: DoorOpen },
  { title: 'Tenants', path: '/business/tenants', icon: Users },
  { title: 'Business', path: '/business/business', icon: BriefcaseBusiness },
];

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  const prop = localStorageServiceSelectedOptions.getItem()?.property;
  const router = useRouter();
  const [properties, setProperties] = useState<IProperty[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [business, setBusiness] = useState<any | null>(null);
  const [user, setUser] = useState<any | null>(null);

  const fetchUser = async () => {
    try {
      const res = await apiFetch("/api/me");
      const data = await res.json();
      setUser(data)
      if (data.role !== UserRoles.OWNER && data.role !== UserRoles.MANAGER && data.role !== UserRoles.ADMIN) {
        router.push('/');
      }
    }
    catch (err) {
      console.log(err);
    }
  };


  const fetchProperties = async () => {
    const res = await apiFetch("/api/property?status=" + PropertyStatus.ACTIVE);
    const data = await res.json();
    setProperties(data);
    if (data.length > 0) {
      if (prop && prop?._id) {
        setSelectedPropertyId(prop?._id);
        return;
      } else {
        localStorageServiceSelectedOptions.setItem({ property: data[0] });
        setSelectedPropertyId(data[0]._id);
      }
    };
  }

  const fetchBusiness = async () => {
    const res = await apiFetch("/api/business");
    const data = await res.json();
    setBusiness(data);
  };


  useEffect(() => {
    fetchUser()
    fetchBusiness();
    fetchProperties();
  }, []);



  const handlePropertySelect = (value: string) => {
    const prop = properties.find((item) => item._id === value);
    setSelectedPropertyId(value);
    localStorageServiceSelectedOptions.setItem({ property: prop });
    window.location.reload();
  };



  const isOwner = user?.role == UserRoles.OWNER;

  // Pages of modules the plan leaves out are replaced by a note with a link to the plans
  const pathname = usePathname();
  const currentPropertyId = selectedPropertyId || prop?._id;
  const planAccess = usePlanAccess(currentPropertyId);
  const modulePage = MODULE_PAGES.find(({ path }) => pathname === path || pathname?.startsWith(`${path}/`));
  const allowedModules = modulePage?.businessWide ? planAccess?.businessModules : planAccess?.modules;
  const locked = modulePage && allowedModules && !allowedModules.includes(modulePage.module);
  const status = business?.subscription?.status;
  const bannerText =
    status === SubscritptionStatus.FREE && business?.subscription?.trialEndsAt && new Date(business.subscription.trialEndsAt) > new Date() ? `Free trial until ${formatDate(business.subscription.trialEndsAt)}`
      : status === SubscritptionStatus.EXPIRED ? 'Your subscription has expired. Renew to keep using Rentities.'
        : status === SubscritptionStatus.CANCELLED ? 'Your subscription was cancelled. Contact support for help.'
          : '';

  const propertySwitcher = (
    <Select value={selectedPropertyId || undefined} onValueChange={handlePropertySelect}>
      <SelectTrigger
        aria-label="Switch property"
        className="h-auto w-auto min-w-0 max-w-full gap-1.5 border-0 bg-transparent p-0 text-left shadow-none focus-visible:ring-0 lg:h-10 lg:min-w-[220px] lg:border lg:border-input lg:bg-card lg:px-3"
      >
        <span className="flex min-w-0 flex-col lg:flex-row lg:items-center lg:gap-2">
          <span className="text-xs font-medium text-muted-foreground lg:hidden">Property</span>
          <span className="truncate text-[15px] font-bold text-foreground lg:font-semibold">
            <SelectValue placeholder="Select property" />
          </span>
        </span>
      </SelectTrigger>
      <SelectContent>
        {properties.map((property: any) => (
          <SelectItem key={property?._id} value={property?._id}>{property?.name} · {property?.category}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const setupButton = business?.subscription
    ? <Button size="sm" onClick={() => router.push('/business/properties')}>+ Add property</Button>
    : <Button size="sm" onClick={() => router.push('/business/subscription-plan')}>Start free trial</Button>;

  return (
    <div className="owner-shell min-h-dvh bg-canvas pb-tabbar lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 md:px-8">
          <button onClick={() => router.push('/business/dashboard')} aria-label="Home" className="shrink-0">
            <Image src={app_config.APP_LOGO} alt="Rentities" height={32} className="lg:hidden" />
            <Image src={app_config.LOGO_WITH_NAME} alt="Rentities" height={30} className="hidden lg:block" />
          </button>

          {/* Phone: the property switcher is the page title. */}
          <div className="min-w-0 flex-1 lg:hidden">
            {isOwner ? (properties?.length ? propertySwitcher : null) : <span className="text-[15px] font-bold">{business?.name || 'Workspace'}</span>}
          </div>

          <div className="hidden flex-1 lg:flex lg:pl-4">
            <DesktopNav items={navItems} />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isOwner && <div className="hidden lg:block">{properties?.length ? propertySwitcher : setupButton}</div>}
            <Button variant="ghost" size="icon" aria-label="Notifications" onClick={() => router.push('/business/notifications')}>
              <Bell className="size-5" />
            </Button>
            <button
              onClick={() => router.push('/business/profile')}
              aria-label="Profile"
              className="grid size-10 place-items-center rounded-xl bg-ink text-sm font-bold text-ink-foreground"
            >
              {user?.firstName ? initials(`${user.firstName} ${user.lastName || ''}`) : <UserIcon size={18} />}
            </button>
          </div>
        </div>

        {isOwner && !properties?.length && user && (
          <div className="px-4 pb-3 lg:hidden"><div className="[&>button]:w-full">{setupButton}</div></div>
        )}
      </header>

      {bannerText && (
        <div className="border-b border-warning/20 bg-warning-soft px-4 py-2 text-center text-sm font-medium text-warning">{bannerText}</div>
      )}

      {status === SubscritptionStatus.EXPIRED
        ? <SubscriptionPlan />
        : <main className="owner-surface">
            {modulePage && !planAccess ? <PageSkeleton rows={4} /> : locked ? (
              <ModuleLocked
                moduleKey={modulePage.module}
                propertyName={modulePage.businessWide ? undefined : properties.find((p) => p._id === currentPropertyId)?.name}
                planName={planAccess?.planName}
                canChangePlan={isOwner}
              />
            ) : children}
          </main>}

      <MobileTabBar items={navItems} />
    </div>
  );
}
