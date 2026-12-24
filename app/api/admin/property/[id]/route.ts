import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import PropertyModel from "@/models/Property";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

/**
 * Admin edits a property:
 *  - subscriptionUnitPrice: number sets a special per-unit price for this property; null or "" goes back to the plan price
 *  - disabled: true/false
 *  - collectOnline: true = rent is paid into the Rentities Razorpay account (needed for UPI Autopay); false = straight to the owner
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if ((getTokenValue(request) as any)?.role !== UserRoles.ADMIN)
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    await connectMongoDB();
    const { id } = await params;
    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if ("subscriptionUnitPrice" in body) {
      const raw = body.subscriptionUnitPrice;
      if (raw === null || raw === "") updates.subscriptionUnitPrice = null;
      else {
        const price = Number(raw);
        if (!Number.isFinite(price) || price < 0)
          return NextResponse.json({ message: "Special price must be 0 or more" }, { status: 400 });
        updates.subscriptionUnitPrice = price;
      }
    }
    if (typeof body.collectOnline === "boolean") updates.is_paymentRecieveSelf = !body.collectOnline;
    if (typeof body.disabled === "boolean") updates.disabled = body.disabled;

    const updated = await PropertyModel.findByIdAndUpdate(id, { $set: updates }, { new: true })
      .populate("businessId", "name")
      .lean();
    if (!updated) return NextResponse.json({ message: "Property not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/admin/property/[id] error:", error);
    return NextResponse.json({ message: "Failed to update property" }, { status: 500 });
  }
}
