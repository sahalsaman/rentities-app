import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import UserModel from "@/models/User";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import { safeUser } from "@/lib/identity";

/** Admin edits a user: disabled (status) and remark. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin: any = getTokenValue(request);
  if (admin?.role !== UserRoles.ADMIN) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    await connectMongoDB();
    const { id } = await params;
    const body = await request.json();
    const updates: Record<string, unknown> = {};
    if (typeof body.disabled === "boolean") {
      if (String(admin.id) === id && body.disabled) return NextResponse.json({ message: "You can't disable your own account" }, { status: 400 });
      updates.disabled = body.disabled;
    }
    if (typeof body.remark === "string") updates.remark = body.remark.trim().slice(0, 1000);

    const updated = await UserModel.findByIdAndUpdate(id, { $set: updates }, { new: true })
      .select("-otp -otpExpireTime -password")
      .lean();
    if (!updated) return NextResponse.json({ message: "User not found" }, { status: 404 });
    return NextResponse.json(safeUser(updated));
  } catch (error) {
    console.error("PATCH /api/admin/user/[id] error:", error);
    return NextResponse.json({ message: "Failed to update user" }, { status: 500 });
  }
}
