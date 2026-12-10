import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import AdminNotificationModel from "@/models/AdminNotification";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

const isAdmin = (request: Request) => (getTokenValue(request) as any)?.role === UserRoles.ADMIN;

// Latest admin notifications and the unread count
export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  await connectMongoDB();
  const [items, unread] = await Promise.all([
    AdminNotificationModel.find().sort({ createdAt: -1 }).limit(100).lean(),
    AdminNotificationModel.countDocuments({ read: false }),
  ]);
  return NextResponse.json({ items, unread });
}

// Mark one ({ id }) or all ({ all: true }) as read
export async function PUT(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  await connectMongoDB();
  const { id, all } = await request.json();
  if (all) await AdminNotificationModel.updateMany({ read: false }, { $set: { read: true } });
  else if (id) await AdminNotificationModel.updateOne({ _id: id }, { $set: { read: true } });
  return NextResponse.json({ ok: true });
}
