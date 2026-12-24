import { NextResponse } from "next/server";
import crypto from "crypto";
import connectMongoDB from "@/lib/db";
import { env } from "@/environment";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import { findSubscriptionInvoice, razorpayReady, syncSubscriptionInvoice } from "@/lib/subscription-payment";

function signatureMatches(orderId: string, paymentId: string, signature: string) {
  const expected = Buffer.from(crypto.createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex"));
  const given = Buffer.from(String(signature || ""));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/**
 * Called when Razorpay Checkout reports success. Checks the signature and that the order is this
 * invoice's, then asks Razorpay itself whether the money was captured. The webhook is the backstop.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user: any = getTokenValue(request);
  if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (user.role !== UserRoles.OWNER) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  if (!razorpayReady()) return NextResponse.json({ message: "Online payment is not set up yet" }, { status: 503 });

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body || {};
    if (!orderId || !paymentId || !signatureMatches(orderId, paymentId, signature))
      return NextResponse.json({ message: "Invalid payment signature" }, { status: 400 });

    await connectMongoDB();
    const invoice = await findSubscriptionInvoice(id, user.businessId);
    if (!invoice) return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
    if (invoice.razorpay_orderId !== orderId)
      return NextResponse.json({ message: "Payment does not match this invoice" }, { status: 400 });

    // paid: false means Razorpay is still confirming; the webhook or the next Pay press settles it.
    return NextResponse.json({ paid: await syncSubscriptionInvoice(invoice) });
  } catch (error: any) {
    console.error("Subscription payment verify error:", error?.error?.description || error?.message);
    return NextResponse.json({ message: "We could not confirm the payment yet" }, { status: 500 });
  }
}
