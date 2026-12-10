import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { BusinessModel } from "@/models/Business";
import { getTokenValue } from "@/utils/tokenHandler";
import { SubscritptionStatus, UserRoles } from "@/utils/contants";

/**
 * Admin edits a business:
 *  - disabled: true/false (business status)
 *  - subscriptionStatus: free | active | cancelled | expired
 *  - removePlan: true removes the business's selected plan (it can start again from its Subscription page)
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if ((getTokenValue(request) as any)?.role !== UserRoles.ADMIN)
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    await connectMongoDB();
    const { id } = await params;
    const body = await request.json();
    const business = await BusinessModel.findById(id);
    if (!business) return NextResponse.json({ message: "Business not found" }, { status: 404 });

    if (typeof body.disabled === "boolean") business.disabled = body.disabled;
    if (typeof body.remark === "string") business.remark = body.remark.trim().slice(0, 500);

    if (body.removePlan === true) {
      business.subscription = undefined;
    } else if (body.subscriptionStatus) {
      if (!Object.values(SubscritptionStatus).includes(body.subscriptionStatus))
        return NextResponse.json({ message: "Invalid subscription status" }, { status: 400 });
      if (!business.subscription) return NextResponse.json({ message: "This business has no plan" }, { status: 400 });
      business.subscription.status = body.subscriptionStatus;
    }

    await business.save();
    const updated = await BusinessModel.findById(id).populate("owner", "firstName lastName countryCode phone _id").lean();
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/admin/business/[id] error:", error);
    return NextResponse.json({ message: "Failed to update business" }, { status: 500 });
  }
}
