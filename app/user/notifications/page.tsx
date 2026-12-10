"use client";
import { Bell, CheckCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import UserLoading from "../loading";

export default function UserNotifications() {
  const [items, setItems] = useState<any[] | null>(null);
  useEffect(() => { apiFetch("/api/notifications").then((response) => response.ok ? response.json() : []).then(setItems); }, []);
  async function markAllRead() { await apiFetch("/api/notifications", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) }); setItems((current) => current?.map((item) => ({ ...item, read: true })) || []); }
  if (!items) return <UserLoading />;
  return <main className="mx-auto max-w-3xl p-4 pb-24 sm:p-6 lg:p-10"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-bold text-blue-700">Updates</p><h1 className="mt-1 text-2xl font-extrabold">Notifications</h1></div>{items.some((item) => !item.read) && <button onClick={markAllRead} className="flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700"><CheckCheck size={17} />Mark all read</button>}</div><div className="mt-6 space-y-3">{items.length ? items.map((item) => <a key={item._id} href={item.href || "#"} className={`block rounded-2xl p-4 shadow-sm ring-1 ${item.read ? "bg-white ring-slate-100" : "bg-blue-50 ring-blue-100"}`}><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-white"><Bell size={18} /></span><div className="min-w-0"><p className="font-extrabold">{item.title}</p><p className="mt-1 text-sm text-slate-600">{item.message}</p><p className="mt-2 text-xs text-slate-400">{new Date(item.createdAt).toLocaleString("en-IN")}</p></div></div></a>) : <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">You’re all caught up.</div>}</div></main>;
}
