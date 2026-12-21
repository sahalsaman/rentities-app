import UserModel from "@/models/User";
import connectMongoDB from "@/lib/db";
import { NextResponse } from "next/server";
import { BusinessModel } from "@/models/Business";
import { SubscriptionBillingCycle, SubscritptionPlan, SubscritptionStatus, UserRoles } from "@/utils/contants";
import { sendOTPText } from "@/utils/sendToWhatsApp";
import { notifyAdmin } from "@/lib/admin-notify";

export async function POST(request) {
  await connectMongoDB();

  const body = await request.json();
  const { phone, countryCode, name, businessName, lastName } = body;

  if (!name) {
    return NextResponse.json({ message: "User Name is required" }, { status: 400 });
  }

  if (!phone) {
    return NextResponse.json({ message: "Phone number is required" }, { status: 400 });
  }

  if (!countryCode) {
    return NextResponse.json({ message: "Country code is required" }, { status: 400 });
  }

  if (!businessName) {
    return NextResponse.json({ message: "Business Name is required" }, { status: 400 });
  }

  const existingUser = await UserModel.findOne({ phone });
  if (existingUser) {
    if (existingUser.disabled) {
      return NextResponse.json({ message: "User account disabled, please contact rentities team " }, { status: 403 });
    }

    if (existingUser.deleted) {
      return NextResponse.json({ message: "User account deleted, please contact rentities team " }, { status: 403 });
    }
    return NextResponse.json({ message: "Phone number already exist" }, { status: 409 });
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpireTime = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  const newUser = await UserModel.create({
    firstName: name,
    lastName: lastName,
    phone,
    countryCode,
    otp,
    otpExpireTime,
    role: UserRoles.OWNER,
    disabled: false,
  });

  // New businesses start on the per-property-type plan; trials are per property type (set by the admin).
  const startDate = new Date();

  const org = await BusinessModel.create({
    name: businessName,
    owner: newUser._id,
    subscription: {
      plan: SubscritptionPlan.PER_UNIT,
      planId: "per_property_type",
      status: SubscritptionStatus.FREE,
      startDate,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      unitPrice: 0,
      paymentMethod: "razorpay",
    },
  });

  await notifyAdmin({
    type: "business",
    title: "New business signed up",
    message: `${businessName || "A business"} · ${name}${lastName ? ` ${lastName}` : ""} (${countryCode || ""} ${phone})`,
    href: "/admin/business",
  });

  await UserModel.findByIdAndUpdate(newUser._id, { businessId: org?._id })

  const result = await sendOTPText(countryCode, phone, otp, newUser?.firstName + " " + newUser?.lastName);
  if (!result?.success) {
    return NextResponse.json({ message: "Account created, but we couldn't send the OTP on WhatsApp. Please log in to get a new code." }, { status: 502 });
  }

  return NextResponse.json({
    message: "OTP sent successfully", data: {
      countryCode: countryCode,
      phone: phone,
    }
  }, { status: 201 });
}
