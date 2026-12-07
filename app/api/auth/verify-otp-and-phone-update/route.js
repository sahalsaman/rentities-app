import UserModel from "@/models/User";
import connectMongoDB from "@/lib/db";
import { NextResponse } from "next/server";
import { getTokenValue, setTokenValue } from "@/utils/tokenHandler";

export async function POST(request) {
  try {
    const { phone, otp, countryCode, newPhone, newCountryCode } = await request.json();
    const token = getTokenValue(request);
    if (!token?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    if (!/^\d{6}$/.test(String(otp || "")) || !/^\d{6,15}$/.test(String(newPhone || "")) || !/^\+\d{1,4}$/.test(String(newCountryCode || "")))
      return NextResponse.json({ message: "Invalid request" }, { status: 400 });

    await connectMongoDB();
    const user = await UserModel.findOne({ _id: token.id, phone, countryCode, disabled: false, deleted: false });
    if (!user) return NextResponse.json({ message: "User not found" }, { status: 404 });
    if (new Date() > new Date(user.otpExpireTime || 0) || user.otp !== otp)
      return NextResponse.json({ message: "Invalid or expired OTP" }, { status: 400 });
    const exists = await UserModel.exists({ phone: newPhone, countryCode: newCountryCode, _id: { $ne: user._id } });
    if (exists) return NextResponse.json({ message: "Phone number is already in use" }, { status: 409 });

    const updatedUser = await UserModel.findByIdAndUpdate(user._id, {
      $set: { phone: newPhone, countryCode: newCountryCode, otpVerified: true },
      $unset: { otp: 1, otpExpireTime: 1 },
    }, { new: true });
    const response = NextResponse.json({ message: "Phone number updated", role: updatedUser.role });
    const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
    response.cookies.set("ARP_Token", setTokenValue(updatedUser), { httpOnly: true, path: "/", maxAge: 604800, sameSite: "lax", secure });
    return response;
  } catch (error) {
    console.error("Phone-change verification error", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
