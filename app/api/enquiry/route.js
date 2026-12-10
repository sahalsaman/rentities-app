import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import LeadModel from "@/models/Lead";
import { UserRoles } from "@/utils/contants";
import { getTokenValue } from "@/utils/tokenHandler";
import { notifyAdmin } from "@/lib/admin-notify";

export async function GET(request) {
  try {
    await connectMongoDB();
    const user = getTokenValue(request);

    if (user?.role !== UserRoles.ADMIN) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    const enquiries = await LeadModel.find().sort({ createdAt: -1 });

    return NextResponse.json(enquiries, { status: 200 });
  } catch (err) {
    console.error("Enquiry error:", err);
    return NextResponse.json({ message: "Failed to process enquiry" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await connectMongoDB();

    const body = await request.json();
    // Public form: accept only contact fields, never status/assign/deleted.
    const allowed = ["name", "countryCode", "phone", "email", "message", "address", "city", "state", "country", "property_type", "lead_from"];
    const fields = Object.fromEntries(allowed.filter((key) => body?.[key] != null && body[key] !== "").map((key) => [key, String(body[key]).trim().slice(0, 2000)]));
    if (!fields.name || !fields.phone) return NextResponse.json({ message: "Name and phone are required" }, { status: 400 });

    // Phone is unique per lead, so a repeat enquiry updates the existing lead instead of failing.
    const lead = await LeadModel.findOneAndUpdate(
      { phone: fields.phone },
      { $set: { ...fields, deleted: false } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    await notifyAdmin({
      type: "enquiry",
      title: "New enquiry",
      message: `${lead.name}${lead.phone ? ` · ${lead.countryCode || ""} ${lead.phone}` : ""}${lead.message ? ` · ${String(lead.message).slice(0, 120)}` : ""}`,
      href: "/admin/enquiries",
    });

    return NextResponse.json(lead, { status: 201 });
  } catch (err) {
    console.error("Enquiry error:", err);
    return NextResponse.json({ message: "Failed to process enquiry" }, { status: 500 });
  }
}
