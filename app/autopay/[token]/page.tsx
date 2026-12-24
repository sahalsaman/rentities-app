"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import Script from "next/script";
import toast from "react-hot-toast";
import { BellRing, CheckCircle2, PauseCircle, ShieldCheck, Smartphone } from "lucide-react";
import { app_config } from "@/app/app-config";
import { formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type Stay = {
  id: string;
  property: string;
  unit: string;
  rent: number;
  frequency: string;
  autopay: { status: string; available: boolean; reason: string; maxAmount: number; approveEachTime: boolean };
};

/** Public page (no login): a tenant turns UPI Autopay on or off from the link their owner shares. */
export default function AutopayPage() {
  const { token } = useParams<{ token: string }>();
  const endpoint = `/api/public/autopay/${encodeURIComponent(token)}`;
  const [data, setData] = useState<{ tenant: string; stays: Stay[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmOff, setConfirmOff] = useState("");

  const send = async (path: string, method: string, body: unknown) => {
    const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(result.message || "Something went wrong. Please try again.");
    return result;
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message);
      setData(body);
    } catch (e: any) {
      setError(e?.message || "Unable to load this page.");
    }
  }, [endpoint]);

  useEffect(() => void load(), [load]);

  const turnOn = async (stay: Stay) => {
    setBusy(stay.id);
    try {
      const Razorpay = (window as any).Razorpay;
      if (!Razorpay) throw new Error("The payment window is still loading. Please try again.");
      const order = await send(endpoint, "POST", { bookingId: stay.id });
      new Razorpay({
        key: order.key,
        order_id: order.orderId,
        customer_id: order.customerId,
        recurring: "1",
        name: order.name,
        description: order.description,
        modal: { ondismiss: () => setBusy("") },
        handler: async (payment: unknown) => {
          try {
            const { status } = await send(`${endpoint}/verify`, "POST", payment);
            if (status === "active") toast.success("UPI Autopay is on.");
            else toast("Approval received. Your bank is confirming it.");
          } catch (e: any) {
            toast.error(e.message);
          } finally {
            setBusy("");
            void load();
          }
        },
      }).open();
    } catch (e: any) {
      toast.error(e.message);
      setBusy("");
    }
  };

  const turnOff = async (stay: Stay) => {
    setBusy(stay.id);
    try {
      await send(endpoint, "DELETE", { bookingId: stay.id });
      toast.success("UPI Autopay is off.");
      setConfirmOff("");
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <main className="min-h-dvh bg-canvas text-foreground">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <div className="mx-auto w-full max-w-md px-4 py-6">
        <Image src={app_config.LOGO_WITH_NAME} alt="Rentities" height={28} />
        <h1 className="mt-6 text-2xl font-bold tracking-tight">Pay rent automatically</h1>
        <p className="mt-1 text-muted-foreground">
          {data ? `Hi ${data.tenant}. ` : ""}Approve once in your UPI app and your rent is paid on time.
        </p>

        {error && <p className="mt-6 rounded-2xl border border-border bg-card p-5 text-center">{error}</p>}
        {!data && !error && <Skeleton className="mt-6 h-56 rounded-2xl" />}
        {data && !data.stays.length && (
          <p className="mt-6 rounded-2xl border border-border bg-card p-5 text-center text-muted-foreground">You have no current stay on Rentities.</p>
        )}

        {data?.stays.map((stay) => {
          const { autopay } = stay;
          const live = autopay.status === "active" || autopay.status === "paused";
          return (
            <section key={stay.id} className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-card">
              <p className="text-sm text-muted-foreground">{[stay.property, stay.unit].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-3xl font-bold tracking-tight">
                {formatMoney(stay.rent)}
                {stay.frequency && <span className="text-base font-medium text-muted-foreground"> / {stay.frequency.toLowerCase()}</span>}
              </p>

              {autopay.status === "active" && (
                <p className="mt-4 flex items-center gap-2 rounded-xl bg-success-soft p-3 text-sm font-semibold text-success">
                  <CheckCircle2 size={18} className="shrink-0" /> Autopay is on, up to {formatMoney(autopay.maxAmount)} each time
                </p>
              )}
              {autopay.status === "paused" && (
                <p className="mt-4 flex items-center gap-2 rounded-xl bg-warning-soft p-3 text-sm font-semibold text-warning">
                  <PauseCircle size={18} className="shrink-0" /> Autopay is paused. Resume it in your UPI app.
                </p>
              )}

              {autopay.available && (
                <>
                  <ul className="mt-4 space-y-3 text-sm">
                    <Point icon={<Smartphone size={18} />}>Use Google Pay, PhonePe, Paytm or another UPI app. An unpaid invoice can be paid in the same step; otherwise ₹1 is charged and refunded. You see the amount before you approve.</Point>
                    <Point icon={<BellRing size={18} />}>You get a message about a day before each payment.{autopay.approveEachTime ? " Because your rent is above ₹15,000, you also approve each payment in your UPI app." : ""}</Point>
                    <Point icon={<ShieldCheck size={18} />}>Never more than {formatMoney(autopay.maxAmount)} in one payment. Turn it off here or in your UPI app at any time.</Point>
                  </ul>
                  <Button block size="lg" className="mt-5" loading={busy === stay.id} onClick={() => turnOn(stay)}>Turn on Autopay</Button>
                </>
              )}
              {!autopay.available && !live && <p className="mt-4 rounded-xl bg-muted p-3 text-sm text-muted-foreground">{autopay.reason}</p>}

              {live && (confirmOff === stay.id ? (
                <div className="mt-4">
                  <p className="text-sm">You will need to pay rent yourself from the next invoice. A payment already in progress may still go through.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => setConfirmOff("")}>Keep it on</Button>
                    <Button variant="danger" loading={busy === stay.id} onClick={() => turnOff(stay)}>Turn off</Button>
                  </div>
                </div>
              ) : (
                <Button variant="outline" block className="mt-4" onClick={() => setConfirmOff(stay.id)}>Turn off Autopay</Button>
              ))}
            </section>
          );
        })}
      </div>
    </main>
  );
}

function Point({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 shrink-0 text-primary">{icon}</span>
      <span>{children}</span>
    </li>
  );
}
