import UserModel from "@/models/User";
import connectMongoDB from "@/lib/db";
import { NextResponse } from "next/server";
import { getTokenValue } from "@/utils/tokenHandler";
import { sendOTPText } from "@/utils/sendToWhatsApp";
import { allowRateLimit, clientIp } from "@/lib/security";

export async function POST(request) {
  try {
    const { phone, countryCode, newPhone, newCountryCode } = await request.json();
    const token = getTokenValue(request);
    if (!token?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    if (!/^\d{6,15}$/.test(String(newPhone || "")) || !/^\+\d{1,4}$/.test(String(newCountryCode || "")))
      return NextResponse.json({ message: "Invalid phone number" }, { status: 400 });
    if (!allowRateLimit(`phone-change:${clientIp(request)}:${token.id}`, 3, 15 * 60 * 1000))
      return NextResponse.json({ message: "Too many requests. Please try again later." }, { status: 429 });

    await connectMongoDB();
    const user = await UserModel.findOne({ _id: token.id, phone, countryCode, disabled: false, deleted: false });
    if (!user) return NextResponse.json({ message: "User not found" }, { status: 404 });
    const exists = await UserModel.exists({ phone: newPhone, countryCode: newCountryCode, _id: { $ne: user._id } });
    if (exists) return NextResponse.json({ message: "Phone number is already in use" }, { status: 409 });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await UserModel.findByIdAndUpdate(user._id, { $set: { otp, otpExpireTime: new Date(Date.now() + 5 * 60 * 1000) } });
    const result = await sendOTPText(newCountryCode, newPhone, otp, `${user.firstName || ""} ${user.lastName || ""}`.trim());
    if (!result?.success) return NextResponse.json({ message: "Unable to send OTP" }, { status: 502 });
    return NextResponse.json({ message: "OTP sent successfully" }, { status: 201 });
  } catch (error) {
    console.error("Phone-change OTP error", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
