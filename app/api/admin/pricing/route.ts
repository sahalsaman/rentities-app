import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import { getPricing } from "@/lib/subscription-billing";
import { getTokenValue } from "@/utils/tokenHandler";
import { PropertyType, UserRoles } from "@/utils/contants";

const isAdmin = (request: Request) => (getTokenValue(request) as any)?.role === UserRoles.ADMIN;

// Price list for the admin pricing page
export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  await connectMongoDB();
  return NextResponse.json(await getPricing());
}

// Save price per unit, description, features, trial days and discount for each property type
export async function PUT(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    await connectMongoDB();
    const body = await request.json();
    const validTypes = new Set<string>(Object.values(PropertyType));
    const prices = (Array.isArray(body?.prices) ? body.prices : [])
      .filter((p: any) => validTypes.has(p?.propertyType))
      .map((p: any) => ({
        propertyType: p.propertyType,
        unitPrice: Math.max(0, Number(p.unitPrice) || 0),
        description: String(p.description || "").trim().slice(0, 500),
        features: (Array.isArray(p.features) ? p.features : [])
          .map((f: unknown) => String(f || "").trim())
          .filter(Boolean)
          .slice(0, 20),
        trialDays: Math.max(0, Math.round(Number(p.trialDays) || 0)),
        discount: Math.min(100, Math.max(0, Number(p.discount) || 0)),
      }));

    await SubscriptionPricingModel.findOneAndUpdate(
      { key: "default" },
      { $set: { prices }, $unset: { trialDays: 1 } },
      { upsert: true, new: true }
    );
    return NextResponse.json(await getPricing());
  } catch (error: any) {
    console.error("PUT /api/admin/pricing error:", error);
    return NextResponse.json({ message: "Failed to save pricing" }, { status: 500 });
  }
}
