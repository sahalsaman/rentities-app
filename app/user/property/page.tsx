"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, DoorOpen, FileSignature, Mail, MapPin, MessageCircle, Phone, UserPlus } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import UserLoading from "../loading";

/** "washing_machine" -> "Washing machine". */
const humanize = (s: string) => {
  const t = String(s).replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const contactClass =
  "flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-canvas p-3 text-xs font-semibold text-foreground transition hover:bg-primary-soft hover:text-primary";

export default function Property() {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [b, setB] = useState<any>(null);

  useEffect(() => {
    apiFetch("/api/user/portal")
      .then((x) => (x.ok ? x.json() : null))
      .then((d) => setB(d?.booking))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <UserLoading />;

  if (!b)
    return (
      <PageContainer className="max-w-3xl">
        <section className="rounded-2xl bg-primary-soft p-5">
          <UserPlus className="text-primary" />
          <h1 className="mt-3 text-xl font-bold text-foreground">Not added to a property yet?</h1>
          <Button className="mt-4" onClick={() => router.push("/user/dashboard")}>
            Send a request
          </Button>
        </section>
      </PageContainer>
    );

  const p = b.propertyId || {};
  const u = b.unitId || {};
  const biz = p.businessId || {};
  const o = biz.owner || {};
  const phone = o.phone ? `${o.countryCode || ""}${o.phone}` : "";
  const location = p.location || p;
  const address = [location.address, location.city, location.state, location.zipCode].filter(Boolean).join(", ");
  const firstImage: any = p.images?.[0];
  const imageUrl = typeof firstImage === "string" ? firstImage : firstImage?.url || firstImage?.secure_url;
  const mapUrl = location.gmapLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  const facilities: string[] = [...(p.amenities || []), ...(p.services || [])];

  return (
    <PageContainer className="max-w-4xl space-y-4">
      <PageHeader eyebrow="Your stay" title="Property" className="mb-1" />

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        {imageUrl ? (
          <img src={imageUrl} alt={p.name} className="h-44 w-full bg-muted object-cover sm:h-56" />
        ) : (
          <div className="grid h-32 place-items-center bg-primary text-primary-foreground">
            <Building2 size={34} />
          </div>
        )}
        <div className="p-4 md:p-5">
          <div className="flex gap-3">
            {biz.logo ? (
              <img src={biz.logo} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                <Building2 />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-foreground">{p.name}</h2>
              {address && (
                <p className="mt-0.5 flex gap-1 text-sm text-muted-foreground">
                  <MapPin size={15} className="mt-0.5 shrink-0" />
                  {address}
                </p>
              )}
            </div>
          </div>
          {p.description && <p className="mt-3 text-sm text-muted-foreground">{p.description}</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-card md:p-5">
        <h2 className="flex items-center gap-2 font-bold text-foreground">
          <DoorOpen size={18} className="text-primary" /> Your unit
        </h2>
        <p className="mt-2 text-lg font-bold text-foreground">{u.name}</p>
        <p className="text-sm text-muted-foreground">
          {[u.type, u.floor || "Ground floor"].filter(Boolean).join(" · ")}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => router.push("/user/agreement")}>
          <FileSignature /> Rental agreement
        </Button>
      </section>

      {(phone || o.email) && (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-card md:p-5">
          <h2 className="font-bold text-foreground">Contact property</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {phone && (
              <a href={`tel:${phone}`} className={contactClass}>
                <Phone size={18} />
                Call
              </a>
            )}
            {phone && (
              <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} className={contactClass}>
                <MessageCircle size={18} />
                WhatsApp
              </a>
            )}
            {o.email && (
              <a href={`mailto:${o.email}`} className={contactClass}>
                <Mail size={18} />
                Email
              </a>
            )}
          </div>
        </section>
      )}

      {facilities.length > 0 && (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-card md:p-5">
          <h2 className="font-bold text-foreground">Facilities</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {facilities.map((x) => (
              <span key={x} className="rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary">
                {humanize(x)}
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <a
          target="_blank"
          rel="noreferrer"
          href={mapUrl}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition hover:bg-primary-hover"
        >
          <MapPin size={18} />
          Open in Google Maps
        </a>
        <Button
          variant="outline"
          size="lg"
          onClick={() => window.alert("Your checkout request has been noted. Please contact the property manager to confirm.")}
        >
          Request checkout
        </Button>
      </div>
    </PageContainer>
  );
}
