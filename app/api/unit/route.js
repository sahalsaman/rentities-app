import mongoose from "mongoose";
import PropertyModel from "@/models/Property";
import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import UnitModel from "@/models/Unit";
import BookingModel from "@/models/Booking";
import { getTokenValue } from "@/utils/tokenHandler";
import { SubscritptionStatus } from "@/utils/contants";
import { BusinessModel } from "@/models/Business";
import { unitLimitMessage } from "@/lib/plan-access";


export async function GET(request) {
  const user = getTokenValue(request);
  if (!user?.businessId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const propertyId = url.searchParams.get("propertyId");
  if (!propertyId || !mongoose.Types.ObjectId.isValid(propertyId)) {
    return NextResponse.json({ message: "Missing propertyId" }, { status: 400 });
  }

  const unitId = url.searchParams.get("unitId");

  await connectMongoDB();

     let filter = {
      propertyId,
      businessId: user?.businessId,
      disabled: false,
      deleted: false
    };

  if (unitId) {
    const unit = await UnitModel.findOne({
      _id: unitId,
      ...filter
    });

    if (!unit) {
      return NextResponse.json(null);
    }

    return NextResponse.json({ ...unit.toObject(), bookingsCount: 0 });
  }

  const units = await UnitModel.find(filter);

  const unitsWithCounts = await Promise.all(
    units.map(async (unit) => {
      const bookingsCount = await BookingModel.countDocuments({
        unitId: unit._id,
      });
      if (bookingsCount) {
        return { ...unit.toObject(), bookingsCount };
      } else {
        return { ...unit.toObject(), bookingsCount: 0 };
      }
    })
  );

  return NextResponse.json(unitsWithCounts);
}


// POST new unit
export async function POST(request) {
  const user = getTokenValue(request);
  if (!user?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  await connectMongoDB();

  const business = await BusinessModel.findById(user.businessId)
  if (!business?.subscription || business?.subscription?.status === SubscritptionStatus.EXPIRED) {
    return NextResponse.json({ message: "Business subscription expired" }, { status: 403 });
  }

  // Units may only be added to a property of the caller's own business.
  const ownsProperty = mongoose.Types.ObjectId.isValid(body.propertyId)
    && await PropertyModel.exists({ _id: body.propertyId, businessId: user.businessId });
  if (!ownsProperty) return NextResponse.json({ message: "Property not found" }, { status: 404 });

  const limitMessage = await unitLimitMessage(body.propertyId, body.isMultipleUnit ? Number(body.numberOfUnits) || 1 : 1);
  if (limitMessage) return NextResponse.json({ message: limitMessage, code: "PLAN" }, { status: 403 });

  if (body.isMultipleUnit) {
   

    const newUnits = [];
    for (let i = 0; i < (body.numberOfUnits || 1); i++) {
      const unitData = { ...body, businessId: user.businessId, name: `${i + 1}` };
      delete unitData.isMultipleUnit;
      delete unitData.numberOfUnits;
      const unit = await UnitModel.create(unitData);
      newUnits.push(unit);
    }
    return NextResponse.json(newUnits, { status: 201 });

  }



  const unit = await UnitModel.create({ ...body, businessId: user.businessId });
  return NextResponse.json(unit, { status: 201 });
}

// PUT update unit
export async function PUT(request) {
  const user = getTokenValue(request);
  if (!user?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  const body = await request.json();
  await connectMongoDB();
  const updated = await UnitModel.findOneAndUpdate({ _id: id, businessId: user.businessId }, body, { new: true });
  return NextResponse.json(updated);
}

// DELETE unit
export async function DELETE(request) {
  const user = getTokenValue(request);
  if (!user?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  await connectMongoDB();
  await UnitModel.findOneAndDelete({ _id: id, businessId: user.businessId });
  return NextResponse.json({ message: "Unit deleted" });
}
