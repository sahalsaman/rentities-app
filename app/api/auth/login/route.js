import UserModel from "@/models/User";
import "@/models"; 
import connectMongoDB from "@/lib/db";
import { NextResponse } from "next/server";
import { sendOTPText } from "@/utils/sendToWhatsApp";
import { UserRoles } from "@/utils/contants";
import { allowRateLimit, clientIp, showOtpInToast } from "@/lib/security";

export async function POST(req) {
  try {
    const { phone, countryCode } = await req.json();

    if (!/^\d{6,15}$/.test(String(phone || ""))) {
      return NextResponse.json({ message: "Phone number is required" }, { status: 400 });
    }
    if (!/^\+\d{1,4}$/.test(String(countryCode || ""))) {
      return NextResponse.json({ message: "Country code is required" }, { status: 400 });
    }
    if (!allowRateLimit(`otp:${clientIp(req)}:${countryCode}${phone}`, 5, 15 * 60 * 1000))
      return NextResponse.json({ message: "Too many requests. Please try again later." }, { status: 429 });

    await connectMongoDB();

    let user = await UserModel.findOne({ phone, countryCode });
    // New WhatsApp numbers start as tenants and complete their profile after OTP verification.
    if (!user) user = await UserModel.create({ phone, countryCode, firstName: "New user", role: UserRoles.USER, profileCompleted: false });

    if (user.disabled) {
      return NextResponse.json({ message: "User account disabled, please contact rentities team " }, { status: 403 });
    }

    if (user.deleted) {
      return NextResponse.json({ message: "User account deleted, please contact rentities team " }, { status: 403 });
    }


    // Local-only test accounts: avoid calling Meta while validating role routing.
    // Production always sends an approved WhatsApp template.
    const isLocalTestAccount = process.env.NODE_ENV !== "production" && ["8547929822", "9947929822"].includes(phone);
    const otp = isLocalTestAccount ? "109876" : Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpireTime = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes from now

    await UserModel.findByIdAndUpdate(user._id, {
      $set: {
        otp,
        otpExpireTime,
        lastLogin: new Date(),
      },
    });

    // Temporary testing aid: echo the code so the login screen can show it in a toast.
    // Always on outside production; on live only while SHOW_OTP_IN_TOAST=true. Anyone who
    // types a phone number then sees its code, so switch it off before real users sign up.
    const exposeOtp = showOtpInToast();
    if (!isLocalTestAccount) {
      const result = await sendOTPText(countryCode, phone, otp, `${user?.firstName} ${user?.lastName}`);
      if (!result?.success && !exposeOtp) return NextResponse.json({ message: result?.error || "Unable to send OTP" }, { status: 502 });
    }

    return NextResponse.json({
      message: "OTP sent successfully", data: {
        countryCode: countryCode,
        phone: phone,
        ...(exposeOtp ? { otp } : {}),
      }
    }, { status: 201 });
  } catch (err) {
    console.error("❌ OTP generation error:", err);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
