"use client";

import { ArrowRight, MessageCircle, Phone } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { showOtpToast } from "@/lib/otp-toast";
import IndianFlag from "../../../public/indian-flag.png";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { Button } from "@/components/ui/button";
import { login } from "@/lib/api";
import { defaultData } from "@/utils/data";

export default function LoginPage() {
  const [phone, setPhone] = useState(""); const [message, setMessage] = useState(""); const [loading, setLoading] = useState(false); const router = useRouter();
  async function sendOtp() { setMessage(""); if (!/^\d{10}$/.test(phone)) return setMessage("Enter a valid 10-digit WhatsApp number."); setLoading(true); try { const res = await login(phone, defaultData.countryCodes); showOtpToast(res?.data?.data?.otp) || toast.success("Your verification code is on its way."); router.push(`/auth/verify-otp?phone=${phone}&countryCode=${encodeURIComponent(defaultData.countryCodes)}`); } catch (error: any) { toast.error(error?.response?.data?.message || "We couldn’t send a code. Please try again."); } finally { setLoading(false); } }
  return <AuthFrame eyebrow="Welcome back" title="Sign in to Rentities" description="Use your WhatsApp number. We’ll send a short verification code—no password to remember."><form className="space-y-6" onSubmit={(event) => { event.preventDefault(); sendOtp(); }}><div><label htmlFor="phone" className="mb-2 block text-sm font-semibold text-foreground">WhatsApp number</label><div className={`flex overflow-hidden rounded-2xl border bg-card transition ${message ? "border-rose-400 ring-4 ring-rose-50" : "border-border focus-within:border-primary focus-within:ring-4 focus-within:ring-blue-50"}`}><span className="flex items-center gap-2 border-r border-border bg-canvas px-3.5 text-sm font-semibold text-foreground"><Image src={IndianFlag} alt="India" width={20} height={14} /> +91</span><input id="phone" autoFocus type="tel" inputMode="numeric" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))} placeholder="Enter 10-digit number" maxLength={10} className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-foreground outline-none placeholder:text-muted-foreground" /></div>{message && <p className="mt-2 text-sm font-medium text-danger">{message}</p>}</div><Button type="submit" variant="blue" loading={loading} className="h-13 w-full rounded-2xl text-base font-semibold shadow-lg shadow-primary/20">Continue securely <ArrowRight size={18} /></Button><div className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><MessageCircle size={16} className="text-success" /> We’ll send your code through WhatsApp</div></form><div className="my-7 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-muted" /> New to Rentities? <span className="h-px flex-1 bg-muted" /></div>
  {/* <a href="/auth/user-signup" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border text-sm font-semibold text-foreground transition hover:border-primary/30 hover:bg-primary-soft hover:text-primary"><Phone size={16} /> Create your account</a> */}
  
  <a href="/auth/signup" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border text-sm font-semibold text-foreground transition hover:border-primary/30 hover:bg-primary-soft hover:text-primary"><Phone size={16} /> Create your business account</a>
  
  
  </AuthFrame>;
}
