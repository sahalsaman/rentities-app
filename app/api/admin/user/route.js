// app/api/managers/route.ts
import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import UserModel from "@/models/User";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import { safeUser } from "@/lib/identity";

// 📍 GET all managers for current org
export async function GET(request) {
  try {
    await connectMongoDB();
    const user = getTokenValue(request);

    if (user?.role !== UserRoles.ADMIN) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const users = await UserModel.find().select("-otp -otpExpireTime -password").sort({ createdAt: -1 }).lean()

    return NextResponse.json(users.map(safeUser), { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
