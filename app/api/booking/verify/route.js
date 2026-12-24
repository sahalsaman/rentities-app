import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectMongoDB from "@/lib/db";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";
import UserModel from "@/models/User";
import { safeIdNumber } from "@/lib/identity";

// Helper to validate ObjectId
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}



export async function POST(request) {
  try {
    const user = getTokenValue(request);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await connectMongoDB();
    const body = await request.json();

    // const user = getTokenValue(request);
    // if (!user?.businessId) {
    //   return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    // }

    if (!body.phone) {
      return NextResponse.json({ message: "Phone number is required" }, { status: 400 });
    }

    const existingUser = await UserModel.findOne({
      phone: body.phone,
      deleted: false,
      disabled: false
    });

    const verificationIdCardNumber = safeIdNumber(body.verificationIdCard, body.verificationIdCardNumber);

    if (existingUser) {
      // Fill in a missing ID, but never replace one the tenant or another owner already gave.
      if (verificationIdCardNumber && !existingUser.verificationIdCardNumber)
        await UserModel.findByIdAndUpdate(existingUser._id, {
          $set: { verificationIdCard: body.verificationIdCard, verificationIdCardNumber },
        });
      return NextResponse.json(
        { message: "User with this phone number already exists", user: { _id: existingUser._id, firstName: existingUser.firstName, lastName: existingUser.lastName } },
        { status: 200 }
      );
    }

    

    const userData = await UserModel.create({
      firstName: body.firstName || "Tenant",
      lastName: body.lastName || "",
      phone: body.phone,
      countryCode: body.countryCode || "+91",
      email: body.email,
      address: body.address,
      note: body.note,
      ...(verificationIdCardNumber && { verificationIdCard: body.verificationIdCard, verificationIdCardNumber }),
      role: UserRoles.USER,
      profileCompleted: true,
    });

    return NextResponse.json(
      { message: "User created", user:userData },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to add booking", details: err.message },
      { status: 400 }
    );
  }
}


export async function PUT(request) {
  try {
    const user = getTokenValue(request);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await connectMongoDB();
    const body = await request.json();

    // const user = getTokenValue(request);
    // if (!user?.businessId) {
    //   return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    // }

    if (!body.phone) {
      return NextResponse.json({ message: "Phone number is required" }, { status: 400 });
    }


    const allowedFields = ["firstName", "lastName", "email", "address", "note", "verificationIdCard", "verificationIdCardNumber"];
    const updates = Object.fromEntries(Object.entries(body).filter(([key]) => allowedFields.includes(key)));
    if (updates.verificationIdCardNumber)
      updates.verificationIdCardNumber = safeIdNumber(updates.verificationIdCard, updates.verificationIdCardNumber);
    const userData = await UserModel.findOneAndUpdate({ phone: body.phone }, updates, { new: true });

    return NextResponse.json(
      { message: "User created", userData },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to add booking", details: err.message },
      { status: 400 }
    );
  }
}
