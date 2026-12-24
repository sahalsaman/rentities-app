"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, FileSignature } from "lucide-react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { AgreementText } from "@/components/AgreementText";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import UserLoading from "../loading";

export default function UserAgreementPage() {
  const [agreement, setAgreement] = useState<any>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/api/user/agreement")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => { setAgreement(data.agreement); setState("ready"); })
      .catch(() => setState("error"));
  }, []);

  async function accept() {
    setSaving(true);
    try {
      const res = await apiFetch("/api/user/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agreementId: agreement._id }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.agreement) setAgreement(data.agreement);
      if (!res.ok) throw new Error(data.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success("Agreement accepted");
    } catch (error: any) {
      toast.error(error?.message || "Unable to accept the agreement. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (state === "loading") return <UserLoading />;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader eyebrow="Your stay" title="Rental agreement" />
      {!agreement ? (
        <EmptyState
          icon={FileSignature}
          title={state === "error" ? "Couldn't load your agreement" : "No agreement yet"}
          description={state === "error" ? "Please check your connection and open this page again." : "It shows up here when your owner sends one."}
        />
      ) : (
        <>
          {agreement.status === "accepted" && (
            <section className="mb-4 flex items-center gap-3 rounded-2xl border border-success/20 bg-success-soft p-4">
              <CheckCircle2 className="shrink-0 text-success" size={24} />
              <p className="text-sm font-semibold text-success">
                Accepted by {agreement.acceptedName || "you"} on {formatDate(agreement.acceptedAt)}
              </p>
            </section>
          )}
          <section className="rounded-2xl border border-border bg-card p-4 shadow-card md:p-5">
            <h2 className="mb-4 text-lg font-bold">{agreement.title}</h2>
            <AgreementText agreement={agreement} />
          </section>
          {agreement.status === "pending" && (
            <div className="mt-4">
              <p className="mb-3 text-sm text-muted-foreground">By pressing Accept, you agree to the terms above. If something is wrong, ask your owner to change it first.</p>
              <Button size="lg" block loading={saving} onClick={accept}>Accept</Button>
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
