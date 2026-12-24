import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import UserModel from "@/models/User";
import { env } from "@/environment";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import { findSubscriptionInvoice, orderForSubscriptionInvoice, razorpayReady, syncSubscriptionInvoice } from "@/lib/subscription-payment";

/** The owner presses Pay on a subscription invoice: returns what Razorpay Checkout needs to open. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user: any = getTokenValue(request);
  if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (user.role !== UserRoles.OWNER)
    return NextResponse.json({ message: "Only the owner can pay subscription invoices" }, { status: 403 });
  if (!razorpayReady())
    return NextResponse.json({ message: "Online payment is not set up yet. Please contact Rentities." }, { status: 503 });

  try {
    const { id } = await context.params;
    await connectMongoDB();
    const invoice = await findSubscriptionInvoice(id, user.businessId);
    if (!invoice) return NextResponse.json({ message: "Invoice not found" }, { status: 404 });

    // An earlier payment may have gone through without the app hearing about it.
    if (await syncSubscriptionInvoice(invoice)) return NextResponse.json({ paid: true });
    if (!(Number(invoice.total_price) >= 1) || (invoice.currency || "₹") !== "₹")
      return NextResponse.json({ message: "This invoice can't be paid online" }, { status: 400 });

    const order = await orderForSubscriptionInvoice(invoice);
    const owner: any = await UserModel.findById(user.id).select("firstName lastName email phone countryCode").lean();
    return NextResponse.json({
      key: env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount, // in paise
      currency: "INR",
      invoiceNumber: invoice.invoiceNumber || "",
      prefill: {
        name: [owner?.firstName, owner?.lastName].filter(Boolean).join(" "),
        email: owner?.email || "",
        contact: owner?.phone ? `${owner.countryCode || ""}${owner.phone}` : "",
      },
    });
  } catch (error: any) {
    console.error("Subscription payment order error:", error?.error?.description || error?.message);
    return NextResponse.json({ message: "Payment could not be started. Please try again." }, { status: 500 });
  }
}
