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

const MAX_UNITS_AT_ONCE = 100;

/** Why these room numbers can't be used in the property, or null if they are all free. */
async function takenMessage(propertyId, names, exceptId) {
  const units = await UnitModel.find({ propertyId, deleted: { $ne: true } }).select("name").lean();
  const used = units.filter((u) => u.name && !(exceptId && String(u._id) === String(exceptId))).map((u) => u.name.trim().toLowerCase());
  const taken = names.filter((name) => used.includes(name.toLowerCase()));
  if (!taken.length) return null;

  const highest = Math.max(0, ...used.filter((name) => /^\d{1,9}$/.test(name)).map(Number));
  const shown = taken.slice(0, 5).join(", ") + (taken.length > 5 ? ` and ${taken.length - 5} more` : "");
  return `Room ${shown} already ${taken.length > 1 ? "exist" : "exists"} in this property. You can start from ${highest + 1}.`;
}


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

  const { isMultipleUnit, numberOfUnits, ...details } = body;
  const count = isMultipleUnit ? Number(numberOfUnits ?? 1) : 1;
  if (!Number.isInteger(count) || count < 1 || count > MAX_UNITS_AT_ONCE) {
    return NextResponse.json({ message: `Number of units must be between 1 and ${MAX_UNITS_AT_ONCE}` }, { status: 400 });
  }

  const limitMessage = await unitLimitMessage(body.propertyId, count);
  if (limitMessage) return NextResponse.json({ message: limitMessage, code: "PLAN" }, { status: 403 });

  const first = String(details.name ?? "1").trim();
  const names = [first];
  if (count > 1) {
    if (!/^\d{1,9}$/.test(first)) {
      return NextResponse.json({ message: "Starting room number must be a number" }, { status: 400 });
    }
    for (let i = 1; i < count; i++) names.push(`${Number(first) + i}`);
  }
  const taken = await takenMessage(body.propertyId, names);
  if (taken) return NextResponse.json({ message: taken }, { status: 409 });

  const units = await UnitModel.insertMany(names.map((name) => ({ ...details, businessId: user.businessId, name })));
  return NextResponse.json(units, { status: 201 });
}

// PUT update unit
export async function PUT(request) {
  const user = getTokenValue(request);
  if (!user?.id) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  const body = await request.json();
  await connectMongoDB();
  if (body.name) {
    body.name = String(body.name).trim();
    const current = await UnitModel.findOne({ _id: id, businessId: user.businessId });
    // Only a changed number is checked, so older units that share one can still be edited.
    if (current && current.name !== body.name) {
      const taken = await takenMessage(current.propertyId, [body.name], id);
      if (taken) return NextResponse.json({ message: taken }, { status: 409 });
    }
  }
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
