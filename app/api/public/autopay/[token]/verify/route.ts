import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import AutopayMandateModel from "@/models/AutopayMandate";
import { checkoutSignatureMatches, syncMandate } from "@/lib/autopay";
import { findTenantByPayToken, noStore } from "../../../tenant-payments/lib";

/** Called by the page after the tenant approves in their UPI app. The webhook and daily job are the backstop. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: noStore });
  try {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = await request.json().catch(() => ({}));
    if (typeof orderId !== "string" || typeof paymentId !== "string" || !checkoutSignatureMatches(orderId, paymentId, signature))
      return json({ message: "Invalid payment signature" }, 400);
    await connectMongoDB();
    const user = await findTenantByPayToken((await params).token);
    const mandate: any = user && (await AutopayMandateModel.findOne({ authOrderId: orderId, userId: user._id }).lean());
    if (!mandate) return json({ message: "Autopay setup not found" }, 404);
    return json({ status: await syncMandate(mandate, paymentId) });
  } catch (error: any) {
    console.error("Autopay verify error:", error?.error?.description || error?.message);
    return json({ message: "Your approval was received. It can take a few minutes to show here." }, 502);
  }
}
