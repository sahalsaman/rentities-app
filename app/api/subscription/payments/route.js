import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { SubscriptionPaymentModel } from "@/models/Business";
import { getTokenValue } from "@/utils/tokenHandler";
import { SubscritptionPaymentStatus } from "@/utils/contants";

// Subscription invoices of the signed-in business for one year.
// The current year also lists older unpaid ones, so December's invoice can still be paid in January.
export async function GET(req) {
  try {
    const user = getTokenValue(req);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const year = Number(searchParams.get("year")) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);
    const inYear = { startDate: { $gte: start, $lt: end } };
    const olderUnpaid = {
      startDate: { $lt: start },
      status: { $in: [SubscritptionPaymentStatus.PENDING, SubscritptionPaymentStatus.OVERDUE] },
    };

    await connectMongoDB();
    const data = await SubscriptionPaymentModel.find({
      businessId: user.businessId,
      ...(year === new Date().getFullYear() ? { $or: [inYear, olderUnpaid] } : inYear),
    }).sort({ startDate: -1 }).lean();

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET /api/subscription/payments error:", error);
    return NextResponse.json({ success: false, message: "Failed to load subscription invoices" }, { status: 500 });
  }
}
