import mongoose from "mongoose";
import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import AgreementModel from "@/models/Agreement";
import Notification from "@/models/Notification";
import UserModel from "@/models/User";
import { agreementView, latestAgreement } from "@/lib/agreement";
import { getTenantContext } from "@/lib/tenant-booking";
import { clientIp, unauthorized } from "@/lib/security";

export async function GET(request: Request) {
  await connectMongoDB();
  const ctx = await getTenantContext(request);
  if (!ctx) return unauthorized();
  return NextResponse.json({ agreement: ctx.booking ? agreementView(await latestAgreement(ctx.booking._id)) : null });
}

/** The tenant presses Accept. Body: { agreementId }, the version that was on their screen. */
export async function POST(request: Request) {
  try {
    await connectMongoDB();
    const ctx = await getTenantContext(request);
    if (!ctx) return unauthorized();
    const { agreementId } = await request.json().catch(() => ({}));
    if (!ctx.booking || !mongoose.Types.ObjectId.isValid(agreementId))
      return NextResponse.json({ message: "Agreement not found" }, { status: 404 });

    const user: any = await UserModel.findById(ctx.token.id).lean();
    if (!user || user.disabled || user.deleted) return unauthorized();
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");

    // Only a pending version can be accepted, so a second press or an outdated page changes nothing.
    const accepted = await AgreementModel.findOneAndUpdate(
      { _id: agreementId, bookingId: ctx.booking._id, userId: ctx.token.id, status: "pending" },
      {
        $set: {
          status: "accepted",
          acceptedAt: new Date(),
          acceptedName: name,
          acceptedPhone: `${user.countryCode || ""}${user.phone || ""}`,
          acceptedIp: clientIp(request),
          acceptedDevice: (request.headers.get("user-agent") || "").slice(0, 300),
        },
      },
      { new: true }
    );
    if (!accepted) {
      const current = await latestAgreement(ctx.booking._id);
      if (current?.status === "accepted" && String(current._id) === String(agreementId))
        return NextResponse.json({ agreement: agreementView(current) });
      return NextResponse.json(
        { message: "The agreement has changed. Please read the new one.", agreement: agreementView(current) },
        { status: 409 }
      );
    }
    // The acceptance is already saved, so a failed notification must not report an error.
    await Notification.create({
      businessId: ctx.booking.businessId,
      title: `${name || "Your tenant"} accepted the rental agreement`,
      message: accepted.title,
      href: `/business/tenants/${ctx.booking._id}`,
    }).catch((error: unknown) => console.error("Agreement notification error", error));
    return NextResponse.json({ agreement: agreementView(accepted) });
  } catch (error) {
    console.error("Agreement accept error", error);
    return NextResponse.json({ message: "Unable to accept the agreement. Please try again." }, { status: 500 });
  }
}
