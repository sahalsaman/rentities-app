import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import UserModel from "@/models/User";
import Notification from "@/models/Notification";
import { getTenantContext } from "@/lib/tenant-booking";
import { kycAvailable, readAadhaarCheck, startAadhaarCheck } from "@/lib/kyc";
import { propertyHasModule } from "@/lib/plan-access";
import { allowRateLimit, unauthorized } from "@/lib/security";

/** Offered when the service is set up and the plan of the tenant's property includes it. */
const offered = async (booking: any) => kycAvailable() && (!booking || (await propertyHasModule(booking.propertyId, "tenantIdCheck")));

const view = (kyc: any, available = kycAvailable()) => ({
  available,
  status: kyc?.status || "none",
  nameOnId: kyc?.nameOnId,
  last4: kyc?.last4,
  verifiedAt: kyc?.verifiedAt,
  reason: kyc?.reason,
});

async function tenant(request: Request) {
  await connectMongoDB();
  const ctx = await getTenantContext(request);
  if (!ctx) return null;
  const user: any = await UserModel.findById(ctx.token.id).lean();
  return !user || user.disabled || user.deleted ? null : { user, booking: ctx.booking };
}

/** The tenant's ID check. While one is open, this also asks the provider for the result. */
export async function GET(request: Request) {
  const ctx = await tenant(request);
  if (!ctx) return unauthorized();
  const { user, booking } = ctx;
  if (user.kyc?.status !== "pending" || !kycAvailable()) return NextResponse.json(view(user.kyc, await offered(booking)));

  try {
    const result = await readAadhaarCheck(user.kyc.verificationId);
    if (result.state === "pending") return NextResponse.json(view(user.kyc));
    // Matching the open check means a double load saves and notifies once.
    const open = { _id: user._id, "kyc.status": "pending", "kyc.verificationId": user.kyc.verificationId };
    if (result.state === "failed") {
      await UserModel.findOneAndUpdate(open, { $set: { "kyc.status": "failed", "kyc.reason": result.reason } });
      return NextResponse.json(view({ status: "failed", reason: result.reason }));
    }
    const kyc = { status: "verified", nameOnId: result.nameOnId, last4: result.last4, verifiedAt: new Date(), consentAt: user.kyc.consentAt };
    const saved = await UserModel.findOneAndUpdate(open, {
      $set: { kyc, verificationIdCard: "Aadhar", verificationIdCardNumber: `XXXX XXXX ${result.last4}` },
    });
    if (saved && booking)
      await Notification.create({
        businessId: booking.businessId,
        title: `${user.firstName || "Your tenant"} verified their Aadhaar`,
        message: `Name on Aadhaar: ${result.nameOnId}`,
        href: `/business/tenants/${booking._id}`,
      }).catch((error: unknown) => console.error("KYC notification error", error));
    return NextResponse.json(view(kyc));
  } catch (error: any) {
    console.error("KYC status error", error?.message);
    return NextResponse.json({ ...view(user.kyc), message: "We couldn't get your result yet. Please check again in a minute." });
  }
}

/** Starts a check. Body: { consent: true }. Answers with the DigiLocker link. */
export async function POST(request: Request) {
  const ctx = await tenant(request);
  if (!ctx) return unauthorized();
  const { user, booking } = ctx;
  if (!(await offered(booking))) return NextResponse.json({ message: "ID verification isn't available yet" }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  if (body.consent !== true) return NextResponse.json({ message: "Your consent is needed first" }, { status: 400 });
  if (user.kyc?.status === "verified") return NextResponse.json({ message: "You are already verified" }, { status: 409 });
  // Every check costs money.
  if (!allowRateLimit(`kyc:${user._id}`, 5, 60 * 60_000))
    return NextResponse.json({ message: "Too many tries. Please try again in an hour." }, { status: 429 });
  try {
    const { verificationId, url } = await startAadhaarCheck();
    await UserModel.findByIdAndUpdate(user._id, { $set: { kyc: { status: "pending", verificationId, consentAt: new Date() } } });
    return NextResponse.json({ url });
  } catch (error: any) {
    console.error("KYC start error", error?.message);
    return NextResponse.json({ message: "Couldn't open DigiLocker. Please try again." }, { status: 502 });
  }
}

/** The tenant takes back their consent: everything the check saved is deleted. */
export async function DELETE(request: Request) {
  const ctx = await tenant(request);
  if (!ctx) return unauthorized();
  const verified = ctx.user.kyc?.status === "verified";
  await UserModel.findByIdAndUpdate(ctx.user._id, {
    $unset: { kyc: 1, ...(verified ? { verificationIdCard: 1, verificationIdCardNumber: 1 } : {}) },
  });
  return NextResponse.json(view(null, await offered(ctx.booking)));
}
