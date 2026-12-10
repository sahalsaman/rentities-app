import UserModel from "@/models/User";
import connectMongoDB from "@/lib/db";
import { NextResponse } from "next/server";
import { BusinessModel } from "@/models/Business";
import { SubscriptionBillingCycle, SubscritptionPlan, SubscritptionStatus, UserRoles } from "@/utils/contants";
import { getPricing, trialEndsAt } from "@/lib/subscription-billing";
import { sendOTPText } from "@/utils/sendToWhatsApp";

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

  // New businesses start on a free trial of the per-property-type plan; the admin sets its length.
  const { trialDays } = await getPricing();
  const startDate = new Date();
  const trialEnd = trialEndsAt(startDate, trialDays);

  const org = await BusinessModel.create({
    name: businessName,
    owner: newUser._id,
    subscription: {
      plan: SubscritptionPlan.PER_UNIT,
      planId: "per_property_type",
      status: SubscritptionStatus.FREE,
      startDate,
      trialEndsAt: trialEnd,
      nextBillingDate: trialEnd,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
      unitPrice: 0,
      paymentMethod: "razorpay",
    },
  });

  await UserModel.findByIdAndUpdate(newUser._id, { businessId: org?._id })

  await sendOTPText(countryCode, phone, otp, newUser?.firstName + " " + newUser?.lastName)

  return NextResponse.json({
    message: "OTP sent successfully", data: {
      countryCode: countryCode,
      phone: phone,
    }
  }, { status: 201 });
}
