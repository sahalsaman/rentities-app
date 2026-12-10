import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { SubscriptionPaymentModel } from "@/models/Business";
import { getTokenValue } from "@/utils/tokenHandler";

// Subscription invoices of the signed-in business for one year
export async function GET(req) {
  try {
    const user = getTokenValue(req);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const year = Number(searchParams.get("year")) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);

    await connectMongoDB();
    const data = await SubscriptionPaymentModel.find({
      businessId: user.businessId,
      startDate: { $gte: start, $lt: end },
    }).sort({ startDate: -1 }).lean();

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET /api/subscription/payments error:", error);
    return NextResponse.json({ success: false, message: "Failed to load subscription invoices" }, { status: 500 });
  }
}
