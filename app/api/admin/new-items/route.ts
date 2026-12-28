import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import AdminSeenModel from "@/models/AdminSeen";
import { BusinessModel, SubscriptionPaymentModel } from "@/models/Business";
import LeadModel from "@/models/Lead";
import PropertyModel from "@/models/Property";
import UserModel from "@/models/User";
import { ADMIN_SECTIONS, isAdminSection, type AdminSection } from "@/lib/admin-new-items";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

// What each list shows. Enquiries and leads are two views of the same collection. Admin accounts never count as new users.
const SOURCES: Record<AdminSection, { model: any; filter?: object }> = {
  business: { model: BusinessModel },
  properties: { model: PropertyModel },
  users: { model: UserModel, filter: { role: { $ne: UserRoles.ADMIN } } },
  payments: { model: SubscriptionPaymentModel },
  enquiries: { model: LeadModel },
  leads: { model: LeadModel },
};

function adminId(request: Request): string | null {
  const user = getTokenValue(request) as any;
  return user?.role === UserRoles.ADMIN ? user.id : null;
}

// How many records this admin has not seen yet, per list
export async function GET(request: Request) {
  const id = adminId(request);
  if (!id) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    await connectMongoDB();
    const seen: any[] = await AdminSeenModel.find({ adminId: id }).lean();
    const seenAt = new Map(seen.map((s) => [s.section, s.seenAt]));
    const counts = await Promise.all(
      (Object.keys(ADMIN_SECTIONS) as AdminSection[]).map(async (section) => {
        const { model, filter } = SOURCES[section];
        const createdAt = seenAt.has(section) ? { $gt: seenAt.get(section) } : { $exists: true };
        return [section, await model.countDocuments({ ...filter, createdAt })];
      })
    );
    return NextResponse.json({ counts: Object.fromEntries(counts) });
  } catch (error) {
    console.error("Failed to count new items:", error);
    return NextResponse.json({ message: "Failed to count new items" }, { status: 500 });
  }
}

// Marks a list as seen up to `seenAt` and returns where the admin had seen it to before (null: never opened)
export async function PUT(request: Request) {
  const id = adminId(request);
  if (!id) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    const { section, seenAt } = await request.json();
    const date = new Date(seenAt);
    if (!isAdminSection(section) || !seenAt || Number.isNaN(date.getTime()))
      return NextResponse.json({ message: "A list and a date are required" }, { status: 400 });
    await connectMongoDB();
    // $max: a slow request from an older tab must not bring seen records back as new.
    const before: any = await AdminSeenModel.findOneAndUpdate(
      { adminId: id, section },
      { $max: { seenAt: date } },
      { upsert: true, new: false }
    ).lean();
    return NextResponse.json({ previousSeenAt: before?.seenAt ?? null });
  } catch (error) {
    console.error("Failed to mark list as seen:", error);
    return NextResponse.json({ message: "Failed to mark list as seen" }, { status: 500 });
  }
}
