import { NextResponse } from "next/server";
import crypto from "crypto";
import connectMongoDB from "@/lib/db";
import InvoiceModel from "@/models/Invoice";
import AutopayMandateModel from "@/models/AutopayMandate";
import { applyTokenStatus, settleCharge, syncMandate } from "@/lib/autopay";
import { settleSubscriptionOrder } from "@/lib/subscription-payment";
import { InvoiceStatus } from "@/utils/contants";
import { env } from "@/environment";

// Razorpay sends POST requests here. In the Razorpay dashboard, subscribe to: payment_link.paid,
// payment.captured, payment.failed, token.confirmed, token.rejected, token.paused, token.resumed, token.cancelled.
export async function POST(req) {
  try {
    const body = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    if (!signature) return NextResponse.json({ message: "Missing signature" }, { status: 400 });

    const secret = env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret || !signatureMatches(body, signature, secret)) {
      console.error("Invalid Razorpay signature!");
      return NextResponse.json({ message: "Invalid signature" }, { status: 403 });
    }

    await connectMongoDB();
    const { event, payload = {} } = JSON.parse(body);
    const payment = payload.payment?.entity;
    const token = payload.token?.entity;

    if (event === "payment_link.paid") await paymentLinkPaid(payload.payment_link?.entity, payment);
    else if ((event === "payment.captured" || event === "payment.failed") && payment?.order_id) await orderPayment(event, payment);
    else if (event?.startsWith("token.") && token?.id) await tokenChanged(event, token);

    return NextResponse.json({ success: true });
  } catch (error) {
    // A 500 makes Razorpay deliver the event again; every handler here is safe to repeat.
    console.error("Razorpay webhook error:", error?.message);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

function signatureMatches(body, signature, secret) {
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(body).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

async function paymentLinkPaid(link, payment) {
  const businessId = link?.notes?.businessId;
  // Razorpay calls the invoice number reference_id on payment links; older links used receipt.
  const invoiceId = link?.receipt || link?.reference_id;
  if (!businessId || !invoiceId) return;
  await InvoiceModel.findOneAndUpdate(
    { invoiceId, businessId },
    { status: InvoiceStatus.PAID, balance: 0, paidAt: new Date(), paymentId: payment?.id }
  );
}

// An order belongs to an Autopay debit, an Autopay approval or an owner's subscription invoice.
async function orderPayment(event, payment) {
  const isCharge = await settleCharge(payment.order_id, {
    id: payment.id,
    status: event === "payment.captured" ? "captured" : "failed",
    reason: payment.error_description,
  });
  if (isCharge || event !== "payment.captured") return;
  const mandate = await AutopayMandateModel.findOne({ authOrderId: payment.order_id }).lean();
  if (mandate) await syncMandate(mandate, payment.id);
  else await settleSubscriptionOrder(payment);
}

async function tokenChanged(event, token) {
  let mandate = await AutopayMandateModel.findOne({ tokenId: token.id }).lean();
  if (!mandate && token.customer_id) {
    // The token can arrive before the payment that created it. Only accept an unambiguous match.
    const waiting = await AutopayMandateModel.find({ customerId: token.customer_id, status: "pending", tokenId: null }).lean();
    if (waiting.length === 1) mandate = { ...waiting[0], tokenId: token.id };
  }
  if (!mandate) return;
  const status = event === "token.resumed" ? "confirmed" : token.recurring_details?.status || event.slice("token.".length);
  await applyTokenStatus(mandate, status, token.recurring_details?.failure_reason);
}
