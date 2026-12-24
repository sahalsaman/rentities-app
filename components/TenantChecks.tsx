"use client";

import { useCallback, useEffect, useState } from "react";
import { FileSignature, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { BookingStatus } from "@/utils/contants";
import { AgreementText } from "@/components/AgreementText";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** The tenant's ID and rental agreement, for the owner or manager. */
export function TenantChecks({ booking }: { booking: any }) {
  const bookingId = booking._id;
  const tenant = booking.userId || {};
  const kyc = tenant.kyc?.status === "verified" ? tenant.kyc : null;
  const left = booking.status === BookingStatus.CHECKED_OUT;
  const [agreement, setAgreement] = useState<any>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [dialog, setDialog] = useState<"read" | "send" | null>(null);
  const [terms, setTerms] = useState({ noticeDays: "30", otherTerms: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    apiFetch(`/api/agreement?bookingId=${bookingId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => { setAgreement(data.agreement); setState("ready"); })
      .catch(() => setState("error"));
  }, [bookingId]);
  // The booking object is replaced after an edit, which can also issue a new agreement.
  useEffect(load, [load, booking]);

  function openSend() {
    setTerms({ noticeDays: String(agreement?.noticeDays ?? 30), otherTerms: agreement?.otherTerms || "" });
    setDialog("send");
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch("/api/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId, ...terms }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message);
      setAgreement(data.agreement);
      setDialog(null);
      toast.success(data.agreement.status === "accepted" ? "Nothing changed, so it stays accepted" : "Agreement sent to the tenant's app");
    } catch (error: any) {
      toast.error(error?.message || "Unable to send the agreement");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-bold text-foreground"><ShieldCheck size={18} className="text-primary" /> ID</h2>
          <Badge variant={kyc ? "success" : "neutral"}>{kyc ? "Verified" : "Not verified"}</Badge>
        </div>
        {kyc ? (
          <>
            <p className="mt-3 font-semibold text-foreground">{kyc.nameOnId}</p>
            <p className="text-sm text-muted-foreground">Name on Aadhaar ending {kyc.last4}. Checked with DigiLocker on {formatDate(kyc.verifiedAt)}.</p>
          </>
        ) : tenant.verificationIdCardNumber ? (
          <>
            <p className="mt-3 font-semibold text-foreground">{tenant.verificationIdCard || "ID"}: {tenant.verificationIdCardNumber}</p>
            <p className="text-sm text-muted-foreground">Typed in, not checked. Please look at the original.</p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No ID added yet.</p>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-bold text-foreground"><FileSignature size={18} className="text-primary" /> Agreement</h2>
          {agreement && (
            <Badge variant={agreement.status === "accepted" ? "success" : "warning"}>
              {agreement.status === "accepted" ? "Accepted" : "Waiting for tenant"}
            </Badge>
          )}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {state === "loading" ? "Loading…"
            : state === "error" ? "Couldn't load the agreement. Please open this page again."
              : !agreement ? "No agreement was sent for this booking."
                : agreement.status === "accepted" ? `${agreement.acceptedName || "The tenant"} accepted it on ${formatDate(agreement.acceptedAt)}.`
                  : "The tenant sees it when they open Rentities."}
        </p>
        {state === "ready" && (
          <div className="mt-3 flex flex-wrap gap-2">
            {agreement && <Button variant="secondary" size="sm" onClick={() => setDialog("read")}>Read</Button>}
            {!left && <Button variant={agreement ? "outline" : "secondary"} size="sm" onClick={openSend}>{agreement ? "Change terms" : "Send agreement"}</Button>}
          </div>
        )}
      </section>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle>{dialog === "read" ? agreement?.title : agreement ? "Change terms" : "Send agreement"}</DialogTitle>
          </DialogHeader>
          {dialog === "read" && agreement && <AgreementText agreement={agreement} />}
          {dialog === "send" && (
            <form onSubmit={send} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                The rent, advance and dates come from the booking.{agreement ? " The tenant has to accept the new version." : ""}
              </p>
              <AgreementTermsFields
                noticeDays={terms.noticeDays}
                otherTerms={terms.otherTerms}
                onChange={(event) => setTerms((current) => ({ ...current, [event.target.name]: event.target.value }))}
              />
              <Button type="submit" block loading={saving}>Send to tenant</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The two terms an owner can set. Also used in the booking form. */
export function AgreementTermsFields({
  noticeDays,
  otherTerms,
  onChange,
}: {
  noticeDays: string | number;
  otherTerms: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}) {
  return (
    <>
      <div>
        <Label htmlFor="noticeDays" className="mb-1.5">Notice before leaving (days)</Label>
        <Input id="noticeDays" name="noticeDays" type="number" min={0} max={365} value={noticeDays} onChange={onChange} required />
        <p className="mt-1 text-xs text-muted-foreground">Used for monthly and yearly rent.</p>
      </div>
      <div>
        <Label htmlFor="otherTerms" className="mb-1.5">Other terms for the agreement</Label>
        <Textarea id="otherTerms" name="otherTerms" maxLength={3000} value={otherTerms} onChange={onChange} placeholder="For example: electricity is paid by the tenant" />
      </div>
    </>
  );
}
