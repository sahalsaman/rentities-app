import { NextResponse } from "next/server";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import PropertyModel from "@/models/Property";
import { env } from "@/environment";
import { InvoiceStatus } from "@/utils/contants";
import { findTenantByPayToken, noStore } from "../../lib";

/** Creates a Razorpay order for one of this tenant's unpaid invoices. */
export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const { invoiceId } = await req.json().catch(() => ({}));
    if (!mongoose.Types.ObjectId.isValid(String(invoiceId || ""))) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404, headers: noStore });
    }

    await connectMongoDB();
    const user = await findTenantByPayToken(token);
    if (!user) return NextResponse.json({ error: "Payment page not found" }, { status: 404, headers: noStore });

    const invoice: any = await InvoiceModel.findOne({ _id: invoiceId, deleted: false, disabled: false }).lean();
    // The invoice must belong to a booking of the tenant behind this token.
    const booking: any = invoice
      ? await BookingModel.findOne({ _id: invoice.bookingId, userId: user._id, deleted: false, disabled: false }).lean()
      : null;
    if (!invoice || !booking) return NextResponse.json({ error: "Invoice not found" }, { status: 404, headers: noStore });

    if (![InvoiceStatus.PENDING, InvoiceStatus.OVERDUE].includes(invoice.status)) {
      return NextResponse.json({ error: "This invoice is already settled." }, { status: 409, headers: noStore });
    }

    if (invoice.autopayStatus === "processing") {
      return NextResponse.json({ error: "UPI Autopay is already collecting this invoice." }, { status: 409, headers: noStore });
    }

    const property: any = await PropertyModel.findById(invoice.propertyId, { name: 1, is_paymentRecieveSelf: 1 }).lean();
    if (property?.is_paymentRecieveSelf !== false) {
      return NextResponse.json(
        { error: "This property collects rent by bank or UPI transfer." },
        { status: 400, headers: noStore }
      );
    }

    const razorpay = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
    const order = await razorpay.orders.create({
      amount: Math.round(Number(invoice.amount) * 100),
      currency: "INR",
      receipt: String(invoice.invoiceId).slice(0, 40),
      notes: {
        businessId: String(invoice.businessId),
        propertyId: String(invoice.propertyId),
        bookingId: String(invoice.bookingId),
        unitId: String(invoice.unitId),
        invoiceId: String(invoice._id),
      },
    });

    return NextResponse.json(
      {
        orderId: order.id,
        key: env.RAZORPAY_KEY_ID,
        amount: Number(invoice.amount),
        currency: "INR",
        invoiceId: String(invoice._id),
        name: property?.name || "Rentities",
        description: `${invoice.type || "Rent"} · ${invoice.invoiceId}`,
      },
      { headers: noStore }
    );
  } catch (error) {
    console.error("Tenant payment order error:", error);
    return NextResponse.json({ error: "Payment could not be started." }, { status: 500, headers: noStore });
  }
}
