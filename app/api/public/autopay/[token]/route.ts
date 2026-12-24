import { NextResponse } from "next/server";
import mongoose from "mongoose";
import "@/models";
import connectMongoDB from "@/lib/db";
import AutopayMandateModel from "@/models/AutopayMandate";
import BookingModel from "@/models/Booking";
import { bookingAutopay, cancelMandate, createAutopaySetup } from "@/lib/autopay";
import { allowRateLimit, clientIp } from "@/lib/security";
import { BookingStatus } from "@/utils/contants";
import { findTenantByPayToken, noStore } from "../../tenant-payments/lib";

type Context = { params: Promise<{ token: string }> };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: noStore });

async function tenantBooking(userId: unknown, bookingId: unknown) {
  if (!mongoose.Types.ObjectId.isValid(String(bookingId || ""))) return null;
  return BookingModel.findOne({ _id: String(bookingId), userId, deleted: false, disabled: false })
    .populate({ path: "propertyId", select: "name is_paymentRecieveSelf" }).lean() as Promise<any>;
}

/** The tenant's current stays and the Autopay status of each. No login: the pay token is the key. */
export async function GET(_request: Request, { params }: Context) {
  try {
    await connectMongoDB();
    const user = await findTenantByPayToken((await params).token);
    if (!user) return json({ message: "This link is not valid." }, 404);
    const bookings: any[] = await BookingModel.find({ userId: user._id, deleted: false, disabled: false, status: BookingStatus.CHECKED_IN })
      .populate({ path: "propertyId", select: "name is_paymentRecieveSelf" }).populate({ path: "unitId", select: "name" }).sort({ createdAt: -1 }).lean();
    return json({
      tenant: `${user.firstName || ""}`.trim() || "Tenant",
      stays: await Promise.all(bookings.map(async (b) => ({
        id: String(b._id),
        property: b.propertyId?.name || "Your property",
        unit: b.unitId?.name || "",
        rent: Number(b.amount || 0),
        frequency: b.frequency || "",
        autopay: await bookingAutopay(b, b.propertyId),
      }))),
    });
  } catch (error: any) {
    console.error("Autopay page error:", error?.message);
    return json({ message: "Unable to load Autopay" }, 500);
  }
}

/** Starts the approval and returns what Razorpay Checkout needs. */
export async function POST(request: Request, { params }: Context) {
  if (!allowRateLimit(`autopay:${clientIp(request)}`, 10, 60_000)) return json({ message: "Too many tries. Please wait a minute." }, 429);
  try {
    await connectMongoDB();
    const { bookingId } = await request.json().catch(() => ({}));
    const user = await findTenantByPayToken((await params).token);
    const booking = user && (await tenantBooking(user._id, bookingId));
    if (!booking) return json({ message: "Stay not found" }, 404);
    const property = booking.propertyId;
    const result = await createAutopaySetup(user, { ...booking, propertyId: property?._id }, property);
    return result.checkout ? json(result.checkout) : json({ message: result.error }, result.status);
  } catch (error: any) {
    console.error("Autopay setup error:", error?.error?.description || error?.message);
    return json({ message: "Autopay could not be started. Please try again." }, 502);
  }
}

/** The tenant turns Autopay off. */
export async function DELETE(request: Request, { params }: Context) {
  try {
    await connectMongoDB();
    const { bookingId } = await request.json().catch(() => ({}));
    const user = await findTenantByPayToken((await params).token);
    const booking = user && (await tenantBooking(user._id, bookingId));
    const mandate = booking && (await AutopayMandateModel.findOne({ bookingId: booking._id, status: { $in: ["active", "paused"] } }).lean());
    if (!mandate) return json({ message: "Autopay is not on for this stay." }, 404);
    await cancelMandate(mandate, "Turned off by the tenant");
    return json({ success: true });
  } catch (error: any) {
    console.error("Autopay cancel error:", error?.message);
    return json({ message: "Autopay could not be turned off here. You can also turn it off in your UPI app." }, 502);
  }
}
