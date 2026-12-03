'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { User, Home, Building, Bell, Users, ReceiptText, BriefcaseBusiness,Lamp } from 'lucide-react';
import localStorageServiceSelectedOptions from '@/utils/localStorageHandler';
import Image from 'next/image';
import { apiFetch } from '@/lib/api';
import { IProperty } from '../types';
import { PropertyStatus, SubscritptionStatus, UserRoles } from '@/utils/contants';
import SubscriptionPlan from './subscription-plan/page';
import { Button } from '@/components/ui/button';
import { app_config } from '../../../app-config';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const prop = localStorageServiceSelectedOptions.getItem()?.property;
  const router = useRouter();
  const pathname = usePathname();
  const [properties, setProperties] = useState<IProperty[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [business, setBusiness] = useState<any | null>(null);
  const [user, setUser] = useState<any | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const options = [
    { title: 'Home', path: '/business/dashboard' },
    { title: 'Invoices', path: '/business/invoices' },
    { title: 'Units', path: '/business/units' },
    { title: 'Tenants', path: '/business/tenants' },
    { title: 'Business', path: '/business/business' },
  ]

  const mobileMenu = [
    { title: 'Home', path: '/business/dashboard', icon: <Home size={21} /> },
    { title: 'Invoices', path: '/business/invoices', icon: <ReceiptText size={21} /> },
    { title: 'Units', path: '/business/units', icon: <Lamp size={21} /> },
    { title: 'Tenants', path: '/business/tenants', icon: <Users size={21} /> },
    { title: 'Business', path: '/business/business', icon: <BriefcaseBusiness size={21} /> },
  ];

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



  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { value } = e.target;
    setSelectedPropertyId(value);
    const prop = properties.find(p => p._id === value)
    localStorageServiceSelectedOptions.setItem({ property: prop });
    window.location.reload();
  };

  const handlePropertySelect = (value: string) => {
    const prop = properties.find((item) => item._id === value);
    setSelectedPropertyId(value);
    localStorageServiceSelectedOptions.setItem({ property: prop });
    window.location.reload();
  };



  return (
    <div className="owner-shell min-h-screen bg-slate-50 pb-24">
      <header className="w-full border-b border-slate-200 bg-white px-4 py-3 shadow-sm md:px-12 lg:px-20">
        <div className="w-full flex justify-between items-center">
          {/* Desktop Nav */}
          <div className="mr-5 block lg:hidden">
            <div className="flex items-center gap-2" 
                onClick={() => router.push('/business/dashboard')} >
              <Image src={app_config.APP_LOGO} alt="Logo" height={32} className='cursor-pointer md:hidden block'/>
              <Image src={app_config.LOGO_WITH_NAME} alt="Logo" height={32} className='cursor-pointer md:block hidden'/>
            </div>

          </div>
          <div className="hidden lg:flex items-center gap-4">
            <div className="flex items-center gap-4" 
                onClick={() => router.push('/business/dashboard')}>
              <Image src={app_config.APP_LOGO} alt="Logo" height={30} className='cursor-pointer md:hidden block'/>
              <Image src={app_config.LOGO_WITH_NAME} alt="Logo" height={30} className='cursor-pointer md:block hidden'/></div>
            {options.map((card, idx) => (
              <div
                key={idx}
                onClick={() => router.push(card.path)}
                className={`cursor-pointer rounded-lg px-3 py-2 text-sm font-medium transition
                  ${pathname === card.path ? "bg-sky-50 text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
              >
                <span>{card.title}</span>
              </div>
            ))}
          </div>
          {/* Profile Dropdown */}
          <div className="flex items-center gap-2 md:gap-5">

            {user?.role == UserRoles.OWNER ?
              <div className='hidden md:block'>
                {properties?.length ? <div >
                  {/* <p className='text-white'>Current Property</p> */}
                  <div className='w-full rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between pr-2'>
                    <Building className='ml-4 text-slate-500' />
                    <Select value={selectedPropertyId || undefined} onValueChange={handlePropertySelect}>
                      <SelectTrigger className="h-12 w-full min-w-[220px] border-0 bg-transparent shadow-none"><SelectValue placeholder="Select Property" /></SelectTrigger>
                      <SelectContent>{properties.map((property: any) => <SelectItem key={property?._id} value={property?._id}>{property?.name} - {property?.category}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div> :
                  business?.subscription ?
                    <Button className=" w-full text-white bg-blue-700 font-semibold text-md rounded-xl px-8 py-6 hover:bg-blue-100 transition" onClick={() => router.push('/business/properties')}>
                      + Add Property
                    </Button> :
                    <Button className=" w-full text-white bg-blue-700 font-semibold text-md rounded-xl px-8 py-6 hover:bg-blue-100 transition" onClick={() => router.push('/business/subscription-plan')}>
                      Start Free Trial
                    </Button>
                }
              </div> : ""}
            <button onClick={() => router.push('/business/notifications')} aria-label="Notifications" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"><Bell size={20} /></button><div className="relative" ref={dropdownRef}>
              <button
                onClick={() => router.push('/business/profile')}
                className="flex items-center justify-center w-10 h-10 md:w-12 md:h-12 rounded-xl bg-blue-900 text-white cursor-pointer transition hover:bg-blue-700"
              >
                <User size={20} />
              </button>
            </div>
          </div>
        </div>

        {user?.role == UserRoles.OWNER ? <div className='block md:hidden mt-3'>
          {properties?.length ?
            <div className='w-full rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between pr-2'>
              <Building className='ml-3 text-slate-500' />
              <Select value={selectedPropertyId || undefined} onValueChange={handlePropertySelect}>
                <SelectTrigger className="h-12 w-full min-w-[220px] border-0 bg-transparent shadow-none"><SelectValue placeholder="Select Property" /></SelectTrigger>
                <SelectContent>{properties.map((property: any) => <SelectItem key={property?._id} value={property?._id}>{property?.name} - {property?.category}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            :
            business?.subscription ?
              <Button className=" w-full bg-blue-700 text-white font-semibold text-md rounded-xl px-8 py-6 hover:bg-blue-100 transition" onClick={() => router.push('/business/properties')}>
                + Add Property
              </Button> :
              <Button className=" w-full bg-blue-700 text-white font-semibold text-md rounded-xl px-8 py-6 hover:bg-blue-100 transition" onClick={() => router.push('/business/subscription-plan')}>
                Start Free Trial
              </Button>
          }
        </div> : ""}
      </header>
      {business?.subscription?.status && business?.subscription?.status !== SubscritptionStatus.ACTIVE ? <div className="bg-amber-100 py-2.5 px-5 text-center text-sm font-medium text-amber-900 md:px-20">
        {business?.subscription?.status === SubscritptionStatus.FREE ? 'Free plan · Upgrade anytime' : business?.subscription?.status === SubscritptionStatus.EXPIRED ? 'Your subscription has expired. Please renew to continue using our services.' : business?.subscription?.status === SubscritptionStatus.CANCELLED ? 'Your subscription has been cancelled. Please contact support for more information.' : ''}
      </div> : ""}

      {business?.subscription?.status === SubscritptionStatus.EXPIRED ? <SubscriptionPlan /> : <main className="owner-surface" style={{padding:"0"}}>{children}</main>}

      {/* Mobile Bottom Menu */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex justify-evenly border-t border-slate-200 bg-white/95 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden">
        {mobileMenu.map((item, idx) => (
          <button
            key={idx}
            onClick={() => router.push(item.path)}
            className={`flex min-w-0 flex-1 flex-col gap-1 items-center rounded-xl py-1.5 text-[10px] font-medium ${pathname === item.path ? "bg-sky-50 text-blue-700" : "text-slate-500"
              }`}
          >
            {item.icon}
            <span className='text-xs'>{item.title}</span>
          </button>
        ))}
      </div>

    </div>
  );
}
