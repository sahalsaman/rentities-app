import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import { SelfRecieveBankOrUpiModel } from "@/models/SelfRecieveBankOrUpi";
import { InvoiceStatus } from "@/utils/contants";
import { maskPhone } from "@/utils/tenantPaymentLink";
import { findTenantByPayToken, noStore } from "../lib";

const DUE = [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE];

/**
 * Public, no-login data for rentities.in/user/<payToken>/payments.
 * Returns only what the tenant needs to pay: their name, a masked phone, their
 * properties and invoices. No ids of other people, no full phone numbers.
 */
export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    await connectMongoDB();
    const user = await findTenantByPayToken(token);
    if (!user) return NextResponse.json({ message: "Payment page not found" }, { status: 404, headers: noStore });

    const bookings: any[] = await BookingModel.find(
      { userId: user._id, deleted: false, disabled: false },
      { _id: 1, propertyId: 1, unitId: 1, status: 1, amount: 1, frequency: 1 }
    ).sort({ createdAt: -1 }).lean();

    const propertyIds = [...new Set(bookings.map((b) => String(b.propertyId)))];
    const unitIds = [...new Set(bookings.map((b) => String(b.unitId)))];
    const [properties, units, invoices]: any[] = await Promise.all([
      PropertyModel.find(
        { _id: { $in: propertyIds } },
        { _id: 1, name: 1, location: 1, city: 1, is_paymentRecieveSelf: 1, selctedSelfRecieveBankOrUpi: 1 }
      ).lean(),
      UnitModel.find({ _id: { $in: unitIds } }, { _id: 1, name: 1 }).lean(),
      InvoiceModel.find(
        { bookingId: { $in: bookings.map((b) => b._id) }, deleted: false, disabled: false },
        { _id: 1, invoiceId: 1, bookingId: 1, amount: 1, type: 1, status: 1, dueDate: 1, paidAt: 1, createdAt: 1, autopayStatus: 1 }
      ).sort({ dueDate: -1 }).lean(),
    ]);

    const accountIds = properties
      .filter((p: any) => p.is_paymentRecieveSelf !== false && p.selctedSelfRecieveBankOrUpi)
      .map((p: any) => p.selctedSelfRecieveBankOrUpi);
    const accounts: any[] = accountIds.length
      ? await SelfRecieveBankOrUpiModel.find(
          { _id: { $in: accountIds } },
          { _id: 1, paymentRecieverOption: 1, accountHolderName: 1, value: 1, ifsc: 1, bankName: 1, branch: 1 }
        ).lean()
      : [];

    const byId = (list: any[]) => new Map(list.map((x) => [String(x._id), x]));
    const propertyMap = byId(properties);
    const unitMap = byId(units);
    const accountMap = byId(accounts);

    const bookingViews = bookings.map((b) => {
      const property: any = propertyMap.get(String(b.propertyId)) || {};
      // Properties collect by bank/UPI transfer unless they explicitly turned it off (the schema default is true).
      const transfer = property.is_paymentRecieveSelf !== false;
      const account: any = transfer ? accountMap.get(String(property.selctedSelfRecieveBankOrUpi)) : null;
      return {
        id: String(b._id),
        status: b.status,
        property: { name: property.name || "Your property", city: property.location?.city || property.city || "" },
        unit: { name: (unitMap.get(String(b.unitId)) as any)?.name || "" },
        paymentMode: transfer ? "transfer" : "online",
        transferAccount: account
          ? {
              type: account.paymentRecieverOption,
              accountHolderName: account.accountHolderName || "",
              value: account.value || "",
              ifsc: account.ifsc || "",
              bankName: account.bankName || "",
              branch: account.branch || "",
            }
          : null,
      };
    });
    const bookingMap = new Map(bookingViews.map((b) => [b.id, b]));

    const invoiceViews = invoices.map((i: any) => {
      const booking = bookingMap.get(String(i.bookingId));
      return {
        id: String(i._id),
        number: i.invoiceId,
        bookingId: String(i.bookingId),
        property: booking?.property.name || "",
        unit: booking?.unit.name || "",
        type: i.type,
        amount: Number(i.amount || 0),
        status: i.status,
        dueDate: i.dueDate,
        paidAt: i.paidAt || null,
        payable: DUE.includes(i.status) && i.autopayStatus !== "processing",
        autopayProcessing: i.autopayStatus === "processing",
      };
    });

    const totalDue = invoiceViews.filter((i: any) => i.payable || i.autopayProcessing).reduce((sum: number, i: any) => sum + i.amount, 0);

    return NextResponse.json(
      {
        tenant: {
          name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Tenant",
          phone: maskPhone(user.countryCode, user.phone),
        },
        bookings: bookingViews,
        invoices: invoiceViews,
        totalDue,
        currency: "INR",
      },
      { headers: noStore }
    );
  } catch (error) {
    console.error("Tenant payments page error:", error);
    return NextResponse.json({ message: "Failed to load payments" }, { status: 500, headers: noStore });
  }
}
