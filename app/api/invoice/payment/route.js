import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import connectMongoDB from "@/lib/db";
import InvoiceModel from "@/models/Invoice";
import BookingModel from "@/models/Booking";
import { env } from "@/environment";

export async function POST(req) {
  try {
    await connectMongoDB();
    const { invoiceId, bookingCode } = await req.json();

    const invoice = await InvoiceModel.findById(invoiceId)

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // This endpoint is deliberately available to tenants from a WhatsApp link.
    // Bind the invoice to that booking reference so an arbitrary invoice ID cannot
    // be used to create an order for another tenant.
    const booking = await BookingModel.findOne({
      _id: invoice.bookingId,
      code: bookingCode,
      disabled: false,
      deleted: false,
    });
    if (!booking) return NextResponse.json({ error: "Invalid booking reference" }, { status: 403 });

    if (invoice.autopayStatus === "processing") {
      return NextResponse.json({ error: "UPI Autopay is already collecting this invoice." }, { status: 409 });
    }

    const razorpay = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });

    const options = {
      amount: invoice.amount * 100, // amount in paise
      currency: "INR",
      receipt: invoice.invoiceId,
      notes: {
        businessId: invoice.businessId,
        propertyId: invoice.propertyId,
        bookingId: invoice.bookingId,
        unitId: invoice.unitId.toString(),
        invoiceId: invoice._id.toString(),
      },
    };

    const order = await razorpay.orders.create(options);

    return NextResponse.json({
      orderId: order.id,
      key: process.env.RAZORPAY_KEY_ID,
      amount: invoice.amount,
      invoiceId: invoice._id,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

