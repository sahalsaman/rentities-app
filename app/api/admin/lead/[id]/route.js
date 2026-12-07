import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import LeadModel from "@/models/Lead";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

export async function PUT(req, { params }) {
  await connectMongoDB();
  const user = getTokenValue(req);
  if (user?.role !== UserRoles.ADMIN) return NextResponse.json({ message: "Forbidden" }, { status: 403 });

  const { id } = params;
  const body = await req.json();

  const lead = await LeadModel.findByIdAndUpdate(id, body, { new: true });

  if (!lead) {
    return new NextResponse(JSON.stringify({ message: "Lead not found" }), {
      status: 404,
    });
  }

  return NextResponse.json(lead);
}



