"use client";

import { Check, Edit3, LogOut, Mail, Phone, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { apiFetch, logout } from "@/lib/api";
import UserLoading from "../loading";

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [booking, setBooking] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { apiFetch("/api/user/portal").then((response) => response.ok ? response.json() : null).then((data) => { setUser(data?.user); setBooking(data?.booking); setForm(data?.user || {}); }); }, []);
  if (!user) return <UserLoading />;

  const name = `${user.firstName || "Guest"} ${user.lastName || ""}`.trim();
  const initials = name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const update = (key: string, value: string) => setForm((current: any) => ({ ...current, [key]: value }));
  async function save() {
    setSaving(true);
    try {
      const response = await apiFetch("/api/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to update profile");
      setUser(data.user); setForm(data.user); setEditing(false); toast.success("Profile updated");
    } catch (error: any) { toast.error(error.message || "Unable to update profile"); } finally { setSaving(false); }
  }

  return <main className="mx-auto max-w-3xl p-4 pb-24 sm:p-6 lg:p-10">
    <p className="text-sm font-bold text-blue-700">Your account</p><div className="mt-1 flex items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Profile</h1><button onClick={() => editing ? save() : setEditing(true)} disabled={saving} className="flex items-center gap-2 rounded-xl bg-blue-700 px-3.5 py-2 text-sm font-bold text-white disabled:opacity-60">{editing ? <Check size={16} /> : <Edit3 size={16} />}{saving ? "Saving…" : editing ? "Save" : "Edit"}</button></div>
    <section className="mt-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100"><div className="flex items-center gap-4">{user?.image?.url ? <img src={user.image.url} alt={name} className="size-16 rounded-3xl object-cover" /> : <span className="grid size-16 place-items-center rounded-3xl bg-blue-900 text-xl font-extrabold text-white">{initials}</span>}<div><h2 className="text-lg font-extrabold">{name}</h2><p className="mt-1 text-sm text-slate-500">Tenant · {booking?.propertyId?.name || "Rentities"}</p></div></div><div className="mt-6 space-y-4 border-t pt-5"><Row icon={<Phone size={18} />} label="WhatsApp" value={user.phone ? `${user.countryCode || ""} ${user.phone}` : "—"} /><Field editing={editing} label="Email" value={form.email || ""} placeholder="Add email" onChange={(value) => update("email", value)} icon={<Mail size={18} />} /><Field editing={editing} label="Address" value={form.address || ""} placeholder="Add address" onChange={(value) => update("address", value)} icon={<ShieldCheck size={18} />} /></div></section>
    <section className="mt-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100"><h2 className="font-extrabold">Verification details</h2><p className="mt-1 text-sm text-slate-500">Keep your identity information up to date for your property team.</p><div className="mt-5 space-y-4"><Field editing={editing} label="ID card type" value={form.verificationIdCard || ""} placeholder="e.g. Aadhaar, Passport" onChange={(value) => update("verificationIdCard", value)} icon={<ShieldCheck size={18} />} /><Field editing={editing} label="ID card number" value={form.verificationIdCardNumber || ""} placeholder="For Aadhaar, only the last 4 digits" onChange={(value) => update("verificationIdCardNumber", value)} icon={<ShieldCheck size={18} />} /></div></section>
    {editing && <button onClick={() => { setForm(user); setEditing(false); }} className="mt-3 w-full rounded-2xl py-3 text-sm font-bold text-slate-600">Cancel</button>}<button onClick={async () => { await logout(); router.push("/auth/login"); }} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white font-bold text-rose-600"><LogOut size={18} />Log out</button>
  </main>;
}
function Row({ icon, label, value }: any) { return <div className="flex gap-3"><span className="text-blue-700">{icon}</span><div><p className="text-xs font-bold text-slate-500">{label}</p><p className="mt-0.5 font-semibold">{value || "Not added"}</p></div></div>; }
function Field({ icon, label, value, placeholder, editing, onChange }: { icon: React.ReactNode; label: string; value: string; placeholder: string; editing: boolean; onChange: (value: string) => void }) { return <div className="flex gap-3"><span className="mt-0.5 text-blue-700">{icon}</span><div className="min-w-0 flex-1"><p className="text-xs font-bold text-slate-500">{label}</p>{editing ? <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /> : <p className="mt-0.5 break-all font-semibold">{value || "Not added"}</p>}</div></div>; }
