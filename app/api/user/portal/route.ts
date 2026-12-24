import { NextResponse } from "next/server";
// Register referenced schemas before nested Mongoose population.
import "@/models";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import UserModel from "@/models/User";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import { safeUser } from "@/lib/identity";

export async function GET(request: Request) {
  try {
    const token: any = getTokenValue(request);
    if (!token?.id || token.role !== UserRoles.USER) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await connectMongoDB();
    const user: any = await UserModel.findById(token.id).lean();
    if (!user || user.disabled || user.deleted) return NextResponse.json({ message: "User not found" }, { status: 404 });
    const booking: any = await BookingModel.findOne({ userId: user._id, disabled: false, deleted: false })
      .sort({ createdAt: -1 }).populate({ path: "propertyId", populate: { path: "businessId", populate: { path: "owner", select: "firstName lastName phone countryCode email" } } }).populate("unitId").lean();
    const invoices = booking ? await InvoiceModel.find({ bookingId: booking._id, disabled: false, deleted: false }).sort({ dueDate: -1 }).lean() : [];
    return NextResponse.json({ user: safeUser(user), booking, invoices });
  } catch (error) {
    console.error("Tenant portal error", error);
    return NextResponse.json({ message: "Unable to load tenant portal" }, { status: 500 });
  }
}
