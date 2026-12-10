import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import Notification from "@/models/Notification";
import BookingModel from "@/models/Booking";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

async function scopeFor(request) {
  const user = getTokenValue(request);
  if (!user?.id) return null;
  if (user.role === UserRoles.USER) {
    const booking = await BookingModel.findOne({ userId: user.id, disabled: false, deleted: false }).sort({ createdAt: -1 }).select("businessId").lean();
    return booking ? { user, filter: { businessId: booking.businessId, userId: user.id } } : { user, filter: { userId: user.id } };
  }
  return user.businessId ? { user, filter: { businessId: user.businessId, $or: [{ userId: user.id }, { userId: null }] } } : null;
}

export async function GET(request) {
  await connectMongoDB();
  const scope = await scopeFor(request);
  if (!scope) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const notifications = await Notification.find(scope.filter).sort({ createdAt: -1 }).limit(30).lean();
  return NextResponse.json(notifications);
}

export async function PUT(request) {
  await connectMongoDB();
  const scope = await scopeFor(request);
  if (!scope) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id, all } = await request.json();
  const filter = all ? scope.filter : { ...scope.filter, _id: id };
  await Notification.updateMany(filter, { $set: { read: true } });
  return NextResponse.json({ ok: true });
}
