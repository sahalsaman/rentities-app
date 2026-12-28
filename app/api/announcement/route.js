import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import AnnouncementModel from "@/models/Announcement";
import Notification from "@/models/Notification";
import BookingModel from "@/models/Booking";
import { AnnouncementType, BookingStatus } from "@/utils/contants";
import { moduleBlocked } from "@/lib/plan-access";
import { getTokenValue } from "@/utils/tokenHandler";

export async function GET(request) {
  try {
    await connectMongoDB();

    const user = getTokenValue(request);
    if (!user?.businessId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const announcements = await AnnouncementModel.find({
      businessId: user.businessId,
    });

    return NextResponse.json(announcements, { status: 200 });
  } catch (error) {
    console.error("Error fetching announcements:", error);
    return NextResponse.json(
      { message: "Failed to fetch announcements" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    await connectMongoDB();

    const user = getTokenValue(request);
    if (!user?.businessId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const blocked = await moduleBlocked(user.businessId, body.propertyId, "announcements");
    if (blocked) return blocked;

    const newAnnouncement = new AnnouncementModel({
      ...body,
      businessId: user.businessId,
      createdBy: user.id,
    });

    await newAnnouncement.save();

    if (newAnnouncement.audienceType === AnnouncementType.ALL || newAnnouncement.audienceType === AnnouncementType.USERS) {
      // Tenant accounts carry no businessId, so reach them through their current bookings.
      const tenantIds = await BookingModel.distinct("userId", {
        businessId: user.businessId,
        ...(newAnnouncement.propertyId ? { propertyId: newAnnouncement.propertyId } : {}),
        status: { $ne: BookingStatus.CHECKED_OUT },
        disabled: false,
        deleted: false,
      });
      if (tenantIds.length) await Notification.insertMany(tenantIds.map((tenantId) => ({
        businessId: user.businessId, userId: tenantId, title: newAnnouncement.title, message: newAnnouncement.message, href: "/user/broadcasts",
      })));
    }

    // add whatsapp message

    return NextResponse.json(newAnnouncement, { status: 201 });
  } catch (error) {
    console.error("Error creating announcement:", error);
    return NextResponse.json(
      { message: "Failed to create announcement" },
      { status: 500 }
    );
  }
}
