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

    if (user.role != UserRoles.ADMIN) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    const enquiries = await LeadModel.find().sort({ createdAt: -1 });

    return NextResponse.json(enquiries, { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await connectMongoDB();

    const body = await request.json();

    const lead = await LeadModel.create(body);
    await notifyAdmin({
      type: "enquiry",
      title: "New enquiry",
      message: `${lead.name}${lead.phone ? ` · ${lead.countryCode || ""} ${lead.phone}` : ""}${lead.message ? ` · ${String(lead.message).slice(0, 120)}` : ""}`,
      href: "/admin/enquiries",
    });

    return NextResponse.json(lead, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
