"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import UserLoading from "../loading";

export default function UserKycPage() {
  const [kyc, setKyc] = useState<any>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  // Coming back from DigiLocker opens this page again, and loading it fetches the result.
  const check = useCallback(async () => {
    const data = await apiFetch("/api/user/kyc").then((res) => (res.ok ? res.json() : null)).catch(() => null);
    setKyc(data || { status: "error" });
    if (data?.message) toast.error(data.message);
  }, []);
  useEffect(() => { void check(); }, [check]);

  async function start() {
    setBusy(true);
    try {
      const res = await apiFetch("/api/user/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.message);
      window.location.assign(data.url);
    } catch (error: any) {
      toast.error(error?.message || "Couldn't open DigiLocker. Please try again.");
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    const res = await apiFetch("/api/user/kyc", { method: "DELETE" }).catch(() => null);
    if (res?.ok) { setKyc(await res.json()); setConsent(false); toast.success("Your Aadhaar details were deleted"); }
    else toast.error("Couldn't delete your details. Please try again.");
    setBusy(false);
  }

  if (!kyc) return <UserLoading />;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader eyebrow="Your account" title="Verify your Aadhaar" />
      {kyc.status === "error" ? (
        <Box><p className="text-sm text-muted-foreground">We couldn't load this page.</p><Button className="mt-4" onClick={check}>Try again</Button></Box>
      ) : kyc.status === "verified" ? (
        <Box>
          <p className="flex items-center gap-2 font-bold text-success"><CheckCircle2 size={22} /> Verified</p>
          <p className="mt-3 font-semibold">{kyc.nameOnId}</p>
          <p className="text-sm text-muted-foreground">Aadhaar ending {kyc.last4}, checked on {formatDate(kyc.verifiedAt)}</p>
          <Button variant="outline" className="mt-5" loading={busy} onClick={remove}>Delete my Aadhaar details</Button>
          <p className="mt-2 text-xs text-muted-foreground">Your owner will then see you as not verified.</p>
        </Box>
      ) : !kyc.available ? (
        <Box><p className="text-sm text-muted-foreground">Online ID verification isn't available yet. Your owner can check your ID in person.</p></Box>
      ) : (
        <Box>
          <span className="grid size-11 place-items-center rounded-2xl bg-primary-soft text-primary"><ShieldCheck size={22} /></span>
          {kyc.status === "pending" && (
            <div className="mt-4 rounded-xl bg-warning-soft p-3 text-sm">
              <p>We haven't got a result from DigiLocker yet. If you finished there, check again.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={check}>Check again</Button>
            </div>
          )}
          {kyc.status === "failed" && <p className="mt-4 rounded-xl bg-danger-soft p-3 text-sm text-danger">{kyc.reason}</p>}
          <p className="mt-4 text-sm text-muted-foreground">
            You sign in to DigiLocker, the government's document app, with the code sent to your Aadhaar mobile number. Then you allow it to share your Aadhaar.
          </p>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
            <span>I allow Rentities to check my Aadhaar, save my name and its last 4 digits, and show them to my property owner and managers to confirm who I am. I can delete them later.</span>
          </label>
          <Button size="lg" block className="mt-5" disabled={!consent} loading={busy} onClick={start}>Continue to DigiLocker</Button>
          <p className="mt-3 text-xs text-muted-foreground">Rather not? Show your owner your passport or driving licence instead.</p>
        </Box>
      )}
    </PageContainer>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <section className="rounded-2xl border border-border bg-card p-5 shadow-card">{children}</section>;
}
