import "@/models";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import { agreementView, issueAgreement, latestAgreement } from "@/lib/agreement";
import { moduleBlocked } from "@/lib/plan-access";
import { unauthorized } from "@/lib/security";
import { getTokenValue } from "@/utils/tokenHandler";
import { BookingStatus, UserRoles } from "@/utils/contants";

const businessOf = (request: Request) => {
  const token: any = getTokenValue(request);
  return token?.businessId && (token.role === UserRoles.OWNER || token.role === UserRoles.MANAGER) ? token.businessId : null;
};

/** The booking's current agreement, for the owner or manager. */
export async function GET(request: Request) {
  const businessId = businessOf(request);
  if (!businessId) return unauthorized();
  const bookingId = new URL(request.url).searchParams.get("bookingId") || "";
  if (!mongoose.Types.ObjectId.isValid(bookingId)) return NextResponse.json({ message: "Invalid booking" }, { status: 400 });
  await connectMongoDB();
  if (!(await BookingModel.exists({ _id: bookingId, businessId }))) return NextResponse.json({ message: "Booking not found" }, { status: 404 });
  return NextResponse.json({ agreement: agreementView(await latestAgreement(bookingId)) });
}

/** Sends the agreement for a booking made before agreements existed, or sends it again with new terms. */
export async function POST(request: Request) {
  const businessId = businessOf(request);
  if (!businessId) return unauthorized();
  const body = await request.json().catch(() => ({}));
  if (!mongoose.Types.ObjectId.isValid(body.bookingId)) return NextResponse.json({ message: "Invalid booking" }, { status: 400 });
  try {
    await connectMongoDB();
    const booking: any = await BookingModel.findOne({ _id: body.bookingId, businessId, deleted: false })
      .populate("propertyId").populate("unitId").populate("userId").populate("businessId").lean();
    if (!booking?.userId) return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    if (booking.status === BookingStatus.CHECKED_OUT) return NextResponse.json({ message: "This tenant has already left" }, { status: 400 });
    const blocked = await moduleBlocked(businessId, booking.propertyId?._id, "rentalAgreement");
    if (blocked) return blocked;
    const agreement = await issueAgreement(
      {
        booking: { ...booking, businessId },
        property: booking.propertyId,
        unit: booking.unitId,
        business: booking.businessId,
        tenant: booking.userId,
      },
      body
    );
    return NextResponse.json({ agreement: agreementView(agreement) }, { status: 201 });
  } catch (error) {
    console.error("Agreement issue error", error);
    return NextResponse.json({ message: "Unable to send the agreement" }, { status: 500 });
  }
}
