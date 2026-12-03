"use client";

import { Building2, Users, DollarSign, Calendar, BellRing, Megaphone, PlusIcon, BadgeDollarSign, QrCodeIcon, Headset, Tickets, Paperclip, Bed, Share, MessageCircleMore, Lamp, ChartNoAxesCombined } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { IProperty } from "@/app/types";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import DashboardCard from "../../../components/card";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";
import BookingAddEditModal from "@/components/BookingFormModal";
import toast from "react-hot-toast";
import { FullscreenLoader } from "@/components/Loader";
import { app_config } from "../../../../app-config";


export default function OwnerDashboard() {
  const router = useRouter();
  const [qrOpen, setQrOpen] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [qrUrl, setQrUrl] = useState("");
  const [loader, setLoader] = useState(true);

  const [status, setStatus] = useState({
    total_units: 0,
    available_units: 0,
    enrollments: 0,
    totalInvoiceAmount: 0,
    totalReceivedAmount: 0,
    noticePeriod: 0
  });
  const current_property = localStorageServiceSelectedOptions.getItem()?.property

  const setQRcodeUrl = () => {
    setQrUrl(`${app_config.PUBLIC_BASE_URL}/user/booking/${current_property?._id}`);
  }

  // Fetch status from backend API
  const fetchDashboardData = async (id?: any) => {
    const start = Date.now();
    if (!id) {
      setLoader(false);
      return;
    }

    setLoader(true);
    try {
      const res = await apiFetch(`/api/dashboard?prop=${id}`); // replace with your API route
      console.log(res);

      if (!res.ok) throw new Error("Failed to fetch dashboard status");
      const data = await res.json();
      setStatus({
        total_units: data.total_units,
        available_units: data.available_units,
        enrollments: data.enrollments,
        totalInvoiceAmount: data.totalInvoiceAmount,
        totalReceivedAmount: data.totalReceivedAmount,
        noticePeriod: data.noticePeriod || 0
      });
      setLoader(false);
    } catch (err) {
      console.error(err);
      setLoader(false);
    }
  };

  const fetchProperties = async () => {
    const res = await apiFetch("/api/property");
    const data = await res.json();
    if (data.length > 0) {
      fetchDashboardData(data[0]._id);
    };
  }

  useEffect(() => {
    fetchDashboardData(current_property?._id);
    if (!current_property?._id) {
      fetchProperties();
    }
  }, []);

  const openQR = () => {
    setQRcodeUrl();
    setQrOpen(true)
  }

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Check this out!",
          text: "Hey, take a look at this awesome page!",
          url: `${app_config.PUBLIC_BASE_URL}/user/booking/${current_property?._id}`,
        });
      } else {
        // fallback for desktop browsers
        alert("Sharing not supported in this browser.");
      }
    } catch (err) {
      console.error("Error sharing:", err);
    }
  };

  const options = [
    { title: 'New Booking', path: 'BOOKING_FORM', icon: <PlusIcon className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
    { title: 'Booking QR', path: 'BOOKING_QR', icon: <QrCodeIcon className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> }, { title: 'Calendar', path: '/business/calendar', icon: <Calendar className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
    { title: 'Dashboard', path: '/business/analytics', icon: <ChartNoAxesCombined className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
    { title: 'Broadcast', path: '/business/announcement', icon: <MessageCircleMore className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
    { title: 'Complaints', path: '/business/announcement', icon: <Paperclip className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
    { title: 'Reminders', path: '/business/reminders', icon: <BellRing className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
    { title: 'Finance', path: '/business/finance', icon: <BadgeDollarSign className="w-6 h-6 md:w-10 md:h-10 min-w-6 min-h-6" /> },
  ];

  if (loader) return <FullscreenLoader />;

  return (
    <main className="text-gray-800 px-4 pt-5 mb-8 md:px-12 lg:px-20">
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-sky-950 to-blue-700 p-5 text-white shadow-lg md:hidden"><p className="text-xs font-semibold tracking-wider text-sky-200">OWNER WORKSPACE</p><h1 className="mt-1 text-2xl font-bold">Your rental overview</h1><p className="mt-1 text-sm text-sky-50/80">Everything important, at a glance.</p></div>
      <h1 className="text-2xl hidden md:block font-bold mb-6">Dashboard</h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <DashboardCard title="Total Units" value={status?.total_units} icon={Building2} />
        <DashboardCard title="Available Units" value={status?.available_units} icon={Lamp} />
        <DashboardCard title="Notice Period" value={status?.noticePeriod} icon={Paperclip} />
        <DashboardCard title="Enrollments" value={status?.enrollments} icon={Users} />
        <DashboardCard title="Monthly Target" value={`${current_property?.currency ?? ""}${status?.totalInvoiceAmount?.toLocaleString()}`} icon={Tickets} />
        <DashboardCard title="Monthly Received" value={`${current_property?.currency ?? ""}${status?.totalReceivedAmount?.toLocaleString()}`} icon={BadgeDollarSign} />
      </div>

      <h2 className="mt-8 text-base font-bold text-slate-800 md:mt-16">Quick actions</h2><div className="grid grid-cols-4 gap-3 mt-4 md:grid-cols-8 md:gap-8">
        {options.map((card, idx) => (
          <div key={idx} className="flex flex-col justify-center items-center gap-1 md:gap-1.5 cursor-pointer hover:scale-105 transition-transform"
            onClick={() => card.path === "BOOKING_FORM" ? setShowBookingModal(true) : card.path === "BOOKING_QR" ? openQR() : card.path==="SUPPORT"? window.open('https://wa.link/61dd4n', '_blank'):router.push(card.path)} >
            <Button className="h-14 w-14 rounded-2xl shadow-sm md:h-20 md:w-20 hover:shadow-lg" variant="blue">
              {card.icon}
            </Button>
            <span className="text-xs md:text-sm  text-nowrap text-center">{card.title}</span>
          </div>
        ))}
      </div>

      {qrOpen && (
        <div className="fixed inset-0  flex justify-center items-center z-50" >
          <div className="bg-white p-6 rounded-lg shadow-2xl text-center flex flex-col justify-center gap-5">
            <h2 className="text-lg font-semibold mb-3">Booking QR Code</h2>

            {/* ✅ Actual QR Code */}
            <QRCodeCanvas
              value={qrUrl}
              size={300}
              bgColor="#ffffff"
              fgColor="#000000"
              level="H"
            // includeMargin={true}
            />

            {/* <p className="text-sm text-gray-500 mt-2 break-all">
              {qrUrl}
            </p> */}
            <div className="space-y-2 mt-4">
              <Button
                className=" w-full"
                onClick={handleShare}
              >
                Share <Share />
              </Button>
              <Button variant="outline"
                className=" w-full"
                onClick={() => setQrOpen(false)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Add Booking Modal */}
      <BookingAddEditModal
        open={showBookingModal}
        onClose={() => {
          setShowBookingModal(false);
        }}
        onSave={() => {
          setShowBookingModal(false);
        }}
      />
    </main>
  );
}
