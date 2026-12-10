import { NextResponse } from "next/server";
import "@/models";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import UnitModel from "@/models/Unit";
import { getTenantContext } from "@/lib/tenant-booking";
import { BookingStatus } from "@/utils/contants";

// Other tenants currently staying in the same unit as the logged-in tenant.
export async function GET(request: Request) {
  try {
    await connectMongoDB();
    const ctx = await getTenantContext(request);
    if (!ctx) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    if (!ctx.booking) return NextResponse.json({ unit: null, coGuests: [] });

    const bookings: any[] = await BookingModel.find({
      unitId: ctx.booking.unitId,
      userId: { $ne: ctx.token.id },
      status: { $ne: BookingStatus.CHECKED_OUT },
      disabled: false,
      deleted: false,
    })
      .sort({ checkIn: 1 })
      .populate("userId", "firstName lastName phone countryCode image")
      .lean();

    const unit = await UnitModel.findById(ctx.booking.unitId).select("name").lean<any>();
    // Only first name, last name, photo and phone: enough to recognise and reach a roommate.
    const coGuests = bookings
      .filter((b) => b.userId)
      .map((b) => ({
        _id: b._id,
        firstName: b.userId.firstName,
        lastName: b.userId.lastName,
        image: b.userId.image?.url,
        phone: b.userId.phone,
        countryCode: b.userId.countryCode,
        checkIn: b.checkIn,
        status: b.status,
      }));
    return NextResponse.json({ unit: unit?.name || null, coGuests });
  } catch (error) {
    console.error("Co-guests error", error);
    return NextResponse.json({ message: "Unable to load co-guests" }, { status: 500 });
  }
}
