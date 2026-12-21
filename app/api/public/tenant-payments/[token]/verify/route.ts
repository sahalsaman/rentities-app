import { NextResponse } from "next/server";
import crypto from "crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import { env } from "@/environment";
import { InvoiceStatus, TransactionType } from "@/utils/contants";
import { findTenantByPayToken, noStore } from "../../lib";

function signatureMatches(orderId: string, paymentId: string, signature: string) {
  const expected = crypto.createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Confirms a Razorpay checkout from the public page and marks the invoice paid.
 * Checks the signature, that the order was created for this invoice, and that the
 * invoice belongs to the tenant behind the token. The Razorpay webhook stays the backstop.
 */
export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const body = await req.json().catch(() => ({}));
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, invoiceId } = body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !signatureMatches(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return NextResponse.json({ error: "Invalid payment signature" }, { status: 400, headers: noStore });
    }
    if (!mongoose.Types.ObjectId.isValid(String(invoiceId || ""))) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404, headers: noStore });
    }

    await connectMongoDB();
    const user = await findTenantByPayToken(token);
    if (!user) return NextResponse.json({ error: "Payment page not found" }, { status: 404, headers: noStore });

    const invoice: any = await InvoiceModel.findOne({ _id: invoiceId, deleted: false }).lean();
    const booking: any = invoice
      ? await BookingModel.findOne({ _id: invoice.bookingId, userId: user._id }).lean()
      : null;
    if (!invoice || !booking) return NextResponse.json({ error: "Invoice not found" }, { status: 404, headers: noStore });

    // A valid signature only proves the order was paid; make sure it was this invoice's order.
    const razorpay = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
    const order: any = await razorpay.orders.fetch(razorpay_order_id);
    if (String(order?.notes?.invoiceId) !== String(invoice._id)) {
      return NextResponse.json({ error: "Payment does not match this invoice" }, { status: 400, headers: noStore });
    }

    if (invoice.status !== InvoiceStatus.PAID) {
      await InvoiceModel.findByIdAndUpdate(invoice._id, {
        status: InvoiceStatus.PAID,
        paymentId: razorpay_payment_id,
        paidAt: new Date(),
        paymentGateway: TransactionType.RAZORPAY,
      });
    }

    return NextResponse.json({ success: true }, { headers: noStore });
  } catch (error) {
    console.error("Tenant payment verify error:", error);
    return NextResponse.json({ error: "Payment verification failed." }, { status: 500, headers: noStore });
  }
}
