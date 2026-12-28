import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import { finishTypePlans, getPricing, normalizePlan } from "@/lib/subscription-billing";
import { getTokenValue } from "@/utils/tokenHandler";
import { PropertyType, UserRoles } from "@/utils/contants";

const isAdmin = (request: Request) => (getTokenValue(request) as any)?.role === UserRoles.ADMIN;

// Price list for the admin pricing page
export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  await connectMongoDB();
  return NextResponse.json(await getPricing());
}

// Save the plans of every property type: name, price per unit, description, modules, limits, features, trial days,
// discount and which plan is the default. A type sent with no plans keeps one free "Standard" plan.
export async function PUT(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    await connectMongoDB();
    const body = await request.json();
    const validTypes = new Set<string>(Object.values(PropertyType));
    const byType = new Map<string, any[]>();
    for (const p of Array.isArray(body?.prices) ? body.prices : []) {
      if (!validTypes.has(p?.propertyType)) continue;
      byType.set(p.propertyType, [...(byType.get(p.propertyType) || []), normalizePlan(p, p.propertyType)]);
    }
    const prices = [...byType.values()].flatMap((plans) => finishTypePlans(plans.slice(0, 10)));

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
