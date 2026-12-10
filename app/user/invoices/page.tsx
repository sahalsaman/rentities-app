"use client";

import { CheckCircle2, FileText, ReceiptText } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { InvoiceStatus } from "@/utils/contants";
import UserLoading from "../loading";

export default function UserInvoicesPage() {
  const router = useRouter(); const [invoices, setInvoices] = useState<any[]>([]); const [loading, setLoading] = useState(true);
  useEffect(() => { apiFetch("/api/user/portal").then(r => r.ok ? r.json() : Promise.reject()).then(data => setInvoices(data.invoices || [])).catch(() => setInvoices([])).finally(() => setLoading(false)); }, []);
  const dateWise = [...invoices].sort((a,b)=>new Date(b.dueDate||b.createdAt).getTime()-new Date(a.dueDate||a.createdAt).getTime()).reduce((groups:any,invoice:any)=>{const key=new Date(invoice.dueDate||invoice.createdAt).toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"});(groups[key]??=[]).push(invoice);return groups},{});
  if (loading) return <UserLoading/>;
  return <main className="mx-auto min-h-[calc(100dvh-8rem)] w-full max-w-3xl px-4 py-6 sm:px-6 lg:max-w-5xl lg:px-10"><h1 className="mt-1 text-2xl font-extrabold">Invoices</h1><p className="mt-1 text-sm text-muted-foreground">Your invoices, grouped by due date.</p>{!invoices.length ? <PortalEmpty onClick={() => router.push("/user/dashboard")}/> : <div className="mt-6 space-y-6">{Object.entries(dateWise).map(([date,items]:any)=><InvoiceGroup key={date} title={date} items={items} tone="amber"/>)}</div>}</main>;
}
function InvoiceGroup({ title, items, tone }: { title: string; items: any[]; tone: "amber" | "emerald" }) { return <section><div className="mb-3 flex items-center gap-2"><span className={`grid size-8 place-items-center rounded-xl ${tone === "amber" ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>{tone === "amber" ? <ReceiptText size={17}/> : <CheckCircle2 size={17}/>}</span><h2 className="font-extrabold">{title}</h2></div>{items.length ? <div className="space-y-2">{items.map(invoice => <div key={invoice._id} className="flex items-center justify-between rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border"><div><p className="font-bold capitalize">{invoice.type || "Rent"}</p><p className="mt-1 text-xs text-muted-foreground">Due {new Date(invoice.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p></div><div className="text-right"><p className="font-extrabold">₹{Number(invoice.amount).toLocaleString("en-IN")}</p><p className={`mt-1 text-xs font-bold ${tone === "amber" ? "text-warning" : "text-success"}`}>{invoice.status}</p></div></div>)}</div> : <p className="rounded-2xl border border-dashed border-border bg-card p-5 text-center text-sm text-muted-foreground">No {title.toLowerCase()} invoices.</p>}</section>; }
function PortalEmpty({ onClick }: { onClick: () => void }) { return <div className="mt-10 rounded-3xl border border-dashed bg-card p-8 text-center"><FileText className="mx-auto text-muted-foreground"/><h2 className="mt-3 font-extrabold">Open a booking first</h2><p className="mt-2 text-sm text-muted-foreground">Use the booking reference sent on WhatsApp to see your invoices.</p><button onClick={onClick} className="mt-5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Open tenant portal</button></div>; }
