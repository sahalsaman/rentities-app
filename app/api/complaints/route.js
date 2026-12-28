import { NextResponse } from "next/server";
import mongoose from "mongoose";
import "@/models";
import connectMongoDB from "@/lib/db";
import ComplaintModel from "@/models/Complaint";
import Notification from "@/models/Notification";
import UserModel from "@/models/User";
import { getTokenValue } from "@/utils/tokenHandler";
import { propertyHasModule } from "@/lib/plan-access";
import { getTenantContext } from "@/lib/tenant-booking";
import { COMPLAINT_CATEGORIES, ComplaintStatus, UserRoles } from "@/utils/contants";

const isId = (id) => id && mongoose.Types.ObjectId.isValid(id);
const BUSINESS_ROLES = [UserRoles.OWNER, UserRoles.MANAGER, UserRoles.ADMIN];

function populate(query) {
  return query
    .populate("userId", "firstName lastName phone countryCode")
    .populate("propertyId", "name")
    .populate("unitId", "name");
}

async function authorName(id) {
  const user = await UserModel.findById(id).select("firstName lastName").lean();
  return user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() : "";
}

// Tenants see their own complaints; owners and managers see their business's, optionally for one property.
export async function GET(request) {
  try {
    await connectMongoDB();
    const token = getTokenValue(request);
    if (!token?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    let filter;
    if (token.role === UserRoles.USER) {
      filter = { userId: token.id, deleted: false };
    } else if (BUSINESS_ROLES.includes(token.role) && token.businessId) {
      const { searchParams } = new URL(request.url);
      const propertyId = searchParams.get("propertyId");
      const status = searchParams.get("status");
      filter = { businessId: token.businessId, deleted: false };
      if (isId(propertyId)) filter.propertyId = propertyId;
      if (status && Object.values(ComplaintStatus).includes(status)) filter.status = status;
    } else {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const complaints = await populate(ComplaintModel.find(filter).sort({ updatedAt: -1 }).limit(200)).lean();
    return NextResponse.json(complaints);
  } catch (error) {
    console.error("Complaints GET error", error);
    return NextResponse.json({ message: "Unable to load complaints" }, { status: 500 });
  }
}

// A tenant raises a complaint about their current stay.
export async function POST(request) {
  try {
    await connectMongoDB();
    const ctx = await getTenantContext(request);
    if (!ctx) return NextResponse.json({ message: "Only tenants can raise complaints" }, { status: 401 });
    if (!ctx.booking) return NextResponse.json({ message: "You need an active booking to raise a complaint" }, { status: 400 });
    if (!(await propertyHasModule(ctx.booking.propertyId, "complaints")))
      return NextResponse.json({ message: "Your property doesn't take complaints in the app. Please contact the owner." }, { status: 403 });

    const body = await request.json();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const category = COMPLAINT_CATEGORIES.includes(body.category) ? body.category : "Other";
    if (!title || !description) return NextResponse.json({ message: "Add a title and a description" }, { status: 400 });

    const complaint = await ComplaintModel.create({
      businessId: ctx.booking.businessId,
      propertyId: ctx.booking.propertyId,
      unitId: ctx.booking.unitId,
      bookingId: ctx.booking._id,
      userId: ctx.token.id,
      category,
      title: title.slice(0, 120),
      description: description.slice(0, 2000),
    });

    // Business-wide notification (no userId) so owners and managers see it.
    const name = await authorName(ctx.token.id);
    await Notification.create({
      businessId: ctx.booking.businessId,
      title: `New complaint: ${complaint.title}`,
      message: `${name || "A tenant"} · ${category}`,
      href: "/business/complaints",
    });

    return NextResponse.json(await populate(ComplaintModel.findById(complaint._id)).lean(), { status: 201 });
  } catch (error) {
    console.error("Complaints POST error", error);
    return NextResponse.json({ message: "Unable to raise complaint" }, { status: 500 });
  }
}

// Add a reply and/or change status. Owners and managers can set any status; a tenant can reply or mark it resolved.
export async function PUT(request) {
  try {
    await connectMongoDB();
    const token = getTokenValue(request);
    if (!token?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const id = new URL(request.url).searchParams.get("id");
    if (!isId(id)) return NextResponse.json({ message: "Invalid complaint" }, { status: 400 });

    const isTenant = token.role === UserRoles.USER;
    const isBusiness = BUSINESS_ROLES.includes(token.role) && token.businessId;
    if (!isTenant && !isBusiness) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const complaint = await ComplaintModel.findOne(
      isTenant ? { _id: id, userId: token.id, deleted: false } : { _id: id, businessId: token.businessId, deleted: false }
    );
    if (!complaint) return NextResponse.json({ message: "Complaint not found" }, { status: 404 });

    const body = await request.json();
    const message = String(body.message || "").trim().slice(0, 2000);
    const status = Object.values(ComplaintStatus).includes(body.status) ? body.status : null;
    if (isTenant && status && status !== ComplaintStatus.RESOLVED) {
      return NextResponse.json({ message: "Tenants can only mark a complaint resolved" }, { status: 403 });
    }
    if (!message && !status) return NextResponse.json({ message: "Nothing to update" }, { status: 400 });

    if (message) {
      complaint.responses.push({ authorId: token.id, authorName: await authorName(token.id), fromTenant: isTenant, message });
      // A tenant writing on a resolved complaint reopens it.
      if (isTenant && !status && complaint.status === ComplaintStatus.RESOLVED) complaint.status = ComplaintStatus.OPEN;
    }
    if (status && status !== complaint.status) {
      complaint.status = status;
      complaint.resolvedAt = status === ComplaintStatus.RESOLVED ? new Date() : undefined;
    }
    await complaint.save();

    if (isBusiness) {
      await Notification.create({
        businessId: complaint.businessId,
        userId: complaint.userId,
        title: `Update on “${complaint.title}”`,
        message: message || `Status changed to ${complaint.status}`,
        href: "/user/complaints",
      });
    } else if (message) {
      await Notification.create({
        businessId: complaint.businessId,
        title: `Tenant replied: ${complaint.title}`,
        message,
        href: "/business/complaints",
      });
    }

    return NextResponse.json(await populate(ComplaintModel.findById(complaint._id)).lean());
  } catch (error) {
    console.error("Complaints PUT error", error);
    return NextResponse.json({ message: "Unable to update complaint" }, { status: 500 });
  }
}
