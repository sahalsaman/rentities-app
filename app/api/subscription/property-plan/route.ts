import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import PropertyModel from "@/models/Property";
import { propertyLimitMessage } from "@/lib/plan-access";
import { getPricing, planForProperty } from "@/lib/subscription-billing";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

/**
 * The owner moves one of their properties to another subscription plan of its property type.
 * Body: { propertyId, planId }. The new plan is used from the next invoice.
 */
export async function PUT(request: Request) {
  const user: any = getTokenValue(request);
  if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (user.role !== UserRoles.OWNER)
    return NextResponse.json({ message: "Only the owner can change subscription plans" }, { status: 403 });
  try {
    const body = await request.json().catch(() => ({}));
    const propertyId = String(body?.propertyId || "");
    const planId = String(body?.planId || "");
    if (!/^[a-f0-9]{24}$/i.test(propertyId) || !planId)
      return NextResponse.json({ message: "propertyId and planId are required" }, { status: 400 });

    await connectMongoDB();
    const property: any = await PropertyModel.findOne({ _id: propertyId, businessId: user.businessId, deleted: { $ne: true } })
      .select("category subscriptionPlanId")
      .lean();
    if (!property) return NextResponse.json({ message: "Property not found" }, { status: 404 });

    const pricing = await getPricing();
    const plan = pricing.prices.find((p) => p.propertyType === property.category && p.planId === planId);
    if (!plan) return NextResponse.json({ message: "That plan is not available for this property type" }, { status: 400 });

    if (planForProperty(pricing, property.category, property.subscriptionPlanId)?.planId !== plan.planId) {
      const limitMessage = await propertyLimitMessage(user.businessId, property.category, plan.planId, propertyId);
      if (limitMessage) return NextResponse.json({ message: limitMessage, code: "PLAN" }, { status: 403 });
    }

    await PropertyModel.findOneAndUpdate(
      { _id: propertyId, businessId: user.businessId },
      { $set: { subscriptionPlanId: plan.planId } },
      { new: true }
    );
    return NextResponse.json({ success: true, propertyId, plan });
  } catch (error) {
    console.error("PUT /api/subscription/property-plan error:", error);
    return NextResponse.json({ message: "Failed to change the plan" }, { status: 500 });
  }
}
