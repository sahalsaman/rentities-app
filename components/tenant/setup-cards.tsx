"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileSignature, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";

const load = (url: string) => apiFetch(url).then((res) => (res.ok ? res.json() : null)).catch(() => null);

/** What a new tenant still has to do: accept the agreement and verify their ID. Shows nothing once done. */
export function SetupCards() {
  const [agreement, setAgreement] = useState<any>(null);
  const [kyc, setKyc] = useState<any>(null);

  useEffect(() => {
    load("/api/user/agreement").then((data) => setAgreement(data?.agreement));
    load("/api/user/kyc").then(setKyc);
  }, []);

  const steps = [
    agreement?.status === "pending" && {
      href: "/user/agreement", icon: FileSignature, title: "Accept your rental agreement", line: "Read the terms and press Accept",
    },
    kyc?.available && kyc.status !== "verified" && {
      href: "/user/kyc", icon: ShieldCheck, title: "Verify your Aadhaar", line: "Takes about 2 minutes in DigiLocker",
    },
  ].filter(Boolean) as { href: string; icon: any; title: string; line: string }[];

  return steps.map(({ href, icon: Icon, title, line }) => (
    <Link
      key={href}
      href={href}
      className="flex w-full items-center gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-4 text-left transition-colors"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card text-warning"><Icon size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{line}</span>
      </span>
      <ChevronRight className="shrink-0 text-muted-foreground" size={20} />
    </Link>
  ));
}
