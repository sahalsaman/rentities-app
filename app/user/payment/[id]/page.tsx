"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Script from "next/script";
import toast from "react-hot-toast";
import { Building2, CheckCircle2, ChevronLeft, Clock3, Copy, CreditCard, FileText, MapPin, ShieldCheck, WalletCards } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { FullscreenLoader } from "@/components/Loader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { DialogTitle } from "@radix-ui/react-dialog";
import { InvoiceStatus, PaymentRecieverOptions } from "@/utils/contants";

export default function UserBookingPayPage() {
  const params = useParams();
  const router = useRouter();
  const bookingCode = typeof params.id === "string" ? params.id : "";
  const [booking, setBooking] = useState<any>(null);
  const [account, setAccount] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState("");
  const [showTransfer, setShowTransfer] = useState(false);

  const loadBooking = async () => {
    if (!bookingCode) return;
    setLoading(true);
    try {
      const response = await apiFetch(`/api/public?id=${encodeURIComponent(bookingCode)}&type=pay`);
      if (!response.ok) throw new Error("We could not find this booking.");
      setBooking(await response.json());
    } catch (error: any) {
      toast.error(error.message || "Unable to load booking details.");
      setBooking(null);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (bookingCode) window.localStorage.setItem("rentities_tenant_booking_code", bookingCode);
    void loadBooking();
  }, [bookingCode]);

  const invoices = booking?.invoices || [];
  const dueInvoices = useMemo(() => invoices.filter((invoice: any) => invoice.status === InvoiceStatus.PENDING || invoice.status === InvoiceStatus.OVERDUE), [invoices]);
  const paidInvoices = useMemo(() => invoices.filter((invoice: any) => invoice.status === InvoiceStatus.PAID), [invoices]);
  const totalDue = dueInvoices.reduce((total: number, invoice: any) => total + Number(invoice.amount || 0), 0);

  async function getTransferDetails() {
    const accountId = booking?.propertyId?.selctedSelfRecieveBankOrUpi;
    if (!accountId) return toast.error("Payment details have not been set by this property.");
    try {
      const response = await apiFetch(`/api/public?id=${encodeURIComponent(accountId)}&type=ac`);
      if (!response.ok) throw new Error("Unable to load payment details.");
      setAccount(await response.json());
      setShowTransfer(true);
    } catch (error: any) { toast.error(error.message || "Unable to load payment details."); }
  }

  async function payInvoice(invoice: any) {
    setPayingId(invoice._id);
    try {
      if (booking?.propertyId?.is_paymentRecieveSelf) { await getTransferDetails(); return; }
      const response = await fetch("/api/invoice/payment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invoiceId: invoice._id, bookingCode }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to start payment.");
      if (!(window as any).Razorpay) throw new Error("Secure payment is still loading. Please try again.");
      new (window as any).Razorpay({ key: data.key, amount: data.amount * 100, currency: "INR", name: booking?.propertyId?.name || "Rentities", description: `${invoice.type} payment`, order_id: data.orderId, theme: { color: "#1d4ed8" }, handler: async (payment: any) => {
        const verify = await fetch("/api/invoice/payment/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payment, invoiceId: data.invoiceId }) });
        const result = await verify.json();
        if (!verify.ok) return toast.error(result.error || "Payment verification failed.");
        toast.success("Payment completed successfully.");
        void loadBooking();
      }}).open();
    } catch (error: any) { toast.error(error.message || "Payment could not be started."); }
    finally { setPayingId(""); }
  }

  function copyValue(value: string) { navigator.clipboard?.writeText(value); toast.success("Copied to clipboard."); }
  if (loading) return <FullscreenLoader />;
  if (!booking) return <main className="grid min-h-dvh place-items-center bg-canvas p-5"><div className="max-w-sm text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary"><FileText size={25}/></div><h1 className="mt-5 text-xl font-bold">Booking not found</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Check the reference in your WhatsApp message, then try again.</p><button onClick={() => router.push("/user/dashboard")} className="mt-6 rounded-xl bg-primary px-5 py-3 font-semibold text-white">Open tenant portal</button></div></main>;

  return <main className="min-h-dvh bg-canvas text-foreground"><Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive"/><div className="mx-auto w-full max-w-md pb-[max(2rem,env(safe-area-inset-bottom))]"><header className="bg-gradient-to-br from-primary to-indigo-800 px-4 pb-20 pt-[max(1rem,env(safe-area-inset-top))] text-white sm:px-6"><button onClick={() => router.push("/user/dashboard")} className="flex items-center gap-1 rounded-lg py-2 text-sm font-semibold text-blue-100"><ChevronLeft size={18}/>Tenant portal</button><div className="mt-6 flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-blue-100">Welcome, {booking.userId?.firstName || "Tenant"}</p><h1 className="mt-1 text-2xl font-extrabold">Your rent overview</h1></div><div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card/15"><Building2 size={22}/></div></div><p className="mt-3 flex items-center gap-1.5 text-sm text-blue-100"><MapPin size={15}/>{booking.propertyId?.name || "Your property"} · {booking.unitId?.name || "Unit"}</p></header><div className="-mt-12 space-y-5 px-4 sm:px-6"><section className="rounded-[1.75rem] bg-card p-5 shadow-xl shadow-blue-950/10"><div className="flex items-start justify-between"><div><p className="text-sm font-semibold text-muted-foreground">Total amount due</p><p className="mt-1 text-3xl font-extrabold tracking-tight">₹{totalDue.toLocaleString("en-IN")}</p></div><div className="grid size-11 place-items-center rounded-2xl bg-warning-soft text-warning"><WalletCards size={21}/></div></div><div className="mt-4 flex items-center gap-2 border-t border-border pt-4 text-sm text-muted-foreground"><Clock3 size={16}/>{dueInvoices.length ? `${dueInvoices.length} payment${dueInvoices.length > 1 ? "s" : ""} awaiting payment` : "No payments awaiting"}</div></section><section><div className="mb-3 flex items-center justify-between"><h2 className="text-base font-extrabold">Current payments</h2>{dueInvoices.length > 0 && <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-bold text-warning">Action needed</span>}</div><div className="space-y-3">{dueInvoices.length ? dueInvoices.map((invoice: any) => <InvoiceCard key={invoice._id} invoice={invoice} loading={payingId === invoice._id} onPay={() => payInvoice(invoice)}/>) : <Empty icon={<CheckCircle2 size={22}/>} text="You are all caught up. No payments are due right now."/>}</div></section><section className="pb-2"><div className="mb-3 flex items-center gap-2"><CheckCircle2 size={18} className="text-success"/><h2 className="text-base font-extrabold">Payment history</h2></div><div className="space-y-2">{paidInvoices.length ? paidInvoices.map((invoice: any) => <div key={invoice._id} className="flex items-center justify-between rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border"><div><p className="font-bold capitalize">{invoice.type || "Rent"}</p><p className="mt-1 text-xs text-muted-foreground">Paid {formatDate(invoice.paidAt || invoice.updatedAt)}</p></div><div className="text-right"><p className="font-extrabold">₹{Number(invoice.amount).toLocaleString("en-IN")}</p><p className="mt-1 text-xs font-semibold text-success">Paid</p></div></div>) : <Empty icon={<FileText size={21}/>} text="Completed payments will appear here."/>}</div></section><p className="flex items-center justify-center gap-1.5 px-2 text-center text-xs leading-5 text-muted-foreground"><ShieldCheck size={14}/>Payments are processed securely by your property&apos;s payment provider.</p></div></div><Dialog open={showTransfer} onOpenChange={setShowTransfer}><DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl p-6 sm:max-w-md"><DialogHeader><DialogTitle>Pay by bank or UPI</DialogTitle></DialogHeader><p className="text-sm leading-6 text-muted-foreground">Transfer the exact amount, then contact your property manager to confirm the payment.</p><div className="mt-2 space-y-3 rounded-2xl bg-canvas p-4 text-sm">{account?.accountHolderName && <Detail label="Account holder" value={account.accountHolderName}/>}<Detail label={account?.paymentRecieverOption === PaymentRecieverOptions.BANK ? "Account number" : "UPI ID / number"} value={account?.value} copy={account?.paymentRecieverOption !== PaymentRecieverOptions.UPIQR}/>{account?.ifsc && <Detail label="IFSC" value={account.ifsc} copy/>}{account?.paymentRecieverOption === PaymentRecieverOptions.UPIQR && <img src={account?.value} alt="UPI payment QR code" className="mx-auto mt-3 size-48 rounded-xl bg-card object-contain p-2"/>}</div><Button className="mt-4 w-full" variant="blue" onClick={() => setShowTransfer(false)}>I understand</Button></DialogContent></Dialog></main>;
}

function InvoiceCard({ invoice, loading, onPay }: { invoice: any; loading: boolean; onPay: () => void }) { const overdue = invoice.status === InvoiceStatus.OVERDUE; return <article className="rounded-3xl bg-card p-4 shadow-sm ring-1 ring-border"><div className="flex justify-between gap-3"><div><p className="font-extrabold capitalize">{invoice.type || "Rent"}</p><p className={`mt-1 text-xs font-semibold ${overdue ? "text-danger" : "text-muted-foreground"}`}>{overdue ? "Overdue" : `Due ${formatDate(invoice.dueDate)}`}</p></div><p className="text-lg font-extrabold">₹{Number(invoice.amount).toLocaleString("en-IN")}</p></div><button disabled={loading} onClick={onPay} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-md shadow-blue-100 disabled:opacity-60"><CreditCard size={17}/>{loading ? "Opening secure payment…" : "Pay securely"}</button></article>; }
function Empty({ icon, text }: { icon: React.ReactNode; text: string }) { return <div className="rounded-2xl border border-dashed border-border bg-card p-5 text-center text-sm leading-6 text-muted-foreground"><span className="mx-auto mb-2 grid size-10 place-items-center rounded-xl bg-canvas text-muted-foreground">{icon}</span>{text}</div>; }
function Detail({ label, value, copy = false }: { label: string; value?: string; copy?: boolean }) { if (!value) return null; return <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p><div className="mt-1 flex items-center justify-between gap-2"><p className="break-all font-semibold text-foreground">{value}</p>{copy && <button onClick={() => { navigator.clipboard?.writeText(value); toast.success("Copied to clipboard."); }} className="shrink-0 rounded-lg p-2 text-primary hover:bg-primary-soft" aria-label={`Copy ${label}`}><Copy size={16}/></button>}</div></div>; }
function formatDate(value?: string) { if (!value) return "—"; return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
