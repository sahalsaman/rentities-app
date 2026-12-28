import { NextResponse } from "next/server";
import mongoose from "mongoose";
// Register referenced schemas before nested Mongoose population.
import "@/models";
import connectMongoDB from "@/lib/db";
import InvoiceModel from "@/models/Invoice";
import { moduleBlocked } from "@/lib/plan-access";
import { getTokenValue } from "@/utils/tokenHandler";
import { sendInvoiceEmail } from "@/utils/sendInvoiceEmail";

// POST /api/invoice/email?id=<invoice _id>
// Emails the invoice to the tenant on its booking. Owner/manager only.
export async function POST(request: Request) {
  try {
    const user: any = getTokenValue(request);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const id = new URL(request.url).searchParams.get("id");
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ message: "Invalid invoice ID" }, { status: 400 });
    }

    await connectMongoDB();
    const invoice: any = await InvoiceModel.findOne({ _id: id, businessId: user.businessId, deleted: false })
      .populate({ path: "bookingId", populate: { path: "userId", select: "firstName lastName email" } })
      .populate({ path: "propertyId", select: "name currency businessId", populate: { path: "businessId", select: "owner", populate: { path: "owner", select: "email" } } })
      .populate({ path: "unitId", select: "name" })
      .lean();

    if (!invoice) return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
    const blocked = await moduleBlocked(user.businessId, invoice.propertyId?._id, "digitalInvoices");
    if (blocked) return blocked;

    // One send per invoice per minute guards against double clicks.
    const minute = Math.floor(Date.now() / 60000);
    const result = await sendInvoiceEmail(invoice, { idempotencyKey: `invoice-email/${id}/${minute}` });

    if (!result.success) return NextResponse.json({ message: result.error }, { status: result.status });
    return NextResponse.json({ message: `Invoice emailed to ${result.to}`, id: result.id });
  } catch (err: any) {
    console.error("Invoice email error", err);
    return NextResponse.json({ message: "Failed to email invoice", details: err?.message }, { status: 500 });
  }
}
