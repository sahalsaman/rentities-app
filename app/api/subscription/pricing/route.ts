import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { BusinessModel } from "@/models/Business";
import { computeBusinessBill, getPricing } from "@/lib/subscription-billing";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

// The business's plans and what next month's invoice would be with today's properties and units
export async function GET(request: Request) {
  const user: any = getTokenValue(request);
  if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  await connectMongoDB();
  const pricing = await getPricing();
  const [business, estimate]: any[] = await Promise.all([
    BusinessModel.findById(user.businessId).select("subscription").lean(),
    computeBusinessBill(user.businessId, pricing),
  ]);
  return NextResponse.json({
    pricing,
    estimate,
    subscription: business?.subscription || null,
    canChangePlan: user.role === UserRoles.OWNER,
  });
}
