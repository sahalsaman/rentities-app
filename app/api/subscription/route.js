import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { BusinessModel } from "@/models/Business";
import { getTokenValue } from "@/utils/tokenHandler";
import { SubscriptionBillingCycle, SubscritptionPlan, SubscritptionStatus, TransactionType } from "@/utils/contants";


// 🔹 Get current subscription
export async function GET(req) {
  await connectMongoDB();
  const user = getTokenValue(req);

  if (!user?.businessId)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const org = await BusinessModel.findById(user.businessId);
  return NextResponse.json(org?.subscription || { message: "Not Activated" });
}

// 🔹 Start the per-property-type plan for a business that has no subscription yet
export async function PUT(req) {
  try {
    await connectMongoDB();
    const user = getTokenValue(req);
    if (!user?.businessId)
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const org = await BusinessModel.findById(user.businessId);
    if (!org) return NextResponse.json({ message: "Business not found" }, { status: 404 });
    if (org.subscription?.status === SubscritptionStatus.ACTIVE || org.subscription?.status === SubscritptionStatus.FREE)
      return NextResponse.json({ success: true, subscription: org.subscription });

    const startDate = new Date();
    org.subscription = {
      plan: SubscritptionPlan.PER_UNIT,
      planId: "per_property_type",
      status: SubscritptionStatus.FREE,
      startDate,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      unitPrice: 0,
      paymentMethod: TransactionType.RAZORPAY,
    };
    await org.save();

    return NextResponse.json({ success: true, subscription: org.subscription });
  } catch (error) {
    console.error("PUT /subscription error:", error);
    return NextResponse.json({ message: "Failed to start subscription" }, { status: 500 });
  }
}
