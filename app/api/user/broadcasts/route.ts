import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import AnnouncementModel from "@/models/Announcement";
import { getTenantContext } from "@/lib/tenant-booking";
import { AnnouncementType } from "@/utils/contants";

// Announcements the tenant's business sent to tenants: business-wide or for the tenant's property.
export async function GET(request: Request) {
  try {
    await connectMongoDB();
    const ctx = await getTenantContext(request);
    if (!ctx) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    if (!ctx.booking) return NextResponse.json([]);

    const broadcasts = await AnnouncementModel.find({
      businessId: ctx.booking.businessId,
      audienceType: { $in: [AnnouncementType.ALL, AnnouncementType.USERS] },
      $or: [{ propertyId: null }, { propertyId: ctx.booking.propertyId }],
      disabled: false,
      deleted: false,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("createdBy", "firstName lastName role")
      .lean();
    return NextResponse.json(broadcasts);
  } catch (error) {
    console.error("Broadcasts error", error);
    return NextResponse.json({ message: "Unable to load broadcasts" }, { status: 500 });
  }
}
