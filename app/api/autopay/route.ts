import { NextResponse } from "next/server";
import mongoose from "mongoose";
import "@/models";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import { autopayUrlFor, bookingAutopay } from "@/lib/autopay";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import { unauthorized } from "@/lib/security";

/**
 * Autopay status and setup link for one booking.
 * Owners and managers pass ?bookingId=; a tenant gets their own latest booking.
 */
export async function GET(request: Request) {
  const user: any = getTokenValue(request);
  const isTenant = user?.role === UserRoles.USER;
  if (!user?.id || (!isTenant && !user.businessId)) return unauthorized();

  const bookingId = new URL(request.url).searchParams.get("bookingId") || "";
  if (!isTenant && !mongoose.Types.ObjectId.isValid(bookingId))
    return NextResponse.json({ message: "Invalid bookingId" }, { status: 400 });

  try {
    await connectMongoDB();
    const booking: any = await BookingModel.findOne(
      isTenant ? { userId: user.id, deleted: false, disabled: false } : { _id: bookingId, businessId: user.businessId, deleted: false }
    ).sort({ createdAt: -1 }).lean();
    if (!booking) return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    const state = await bookingAutopay(booking);
    const showLink = state.available || state.status === "active" || state.status === "paused";
    return NextResponse.json({ ...state, url: showLink ? await autopayUrlFor(booking.userId) : null });
  } catch (error: any) {
    console.error("Autopay status error:", error?.message);
    return NextResponse.json({ message: "Unable to load Autopay" }, { status: 500 });
  }
}
