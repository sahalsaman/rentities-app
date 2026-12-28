import "@/models"; 
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import { getTokenValue } from "@/utils/tokenHandler";
import UnitModel from "@/models/Unit";
import { BookingStatus, UnitStatus } from "@/utils/contants";
import { nextBillingDateAfter } from "@/utils/functions";
import { tenantLimitMessage } from "@/lib/plan-access";
import { createBooking } from "@/lib/create-booking";
import { issueAgreement, latestAgreement, termsChanged } from "@/lib/agreement";
import { BusinessModel } from "@/models/Business";
import PropertyModel from "@/models/Property";
import UserModel from "@/models/User";

// Helper to validate ObjectId
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// GET bookings (optionally filter by propertyId and/or unitId)
export async function GET(request) {
  try {
    await connectMongoDB();
    const { searchParams } = new URL(request.url);
    const bookingId = searchParams.get("bookingId");

    const user = getTokenValue(request);
    if (!user?.businessId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    if (bookingId) {
      const bookings = await BookingModel.findOne({ _id: bookingId, businessId: user.businessId }).populate("userId");

      return NextResponse.json(bookings);
    }


    const propertyId = searchParams.get("propertyId");
    const unitId = searchParams.get("unitId");

    let filter = {
      businessId: user?.businessId,
      disabled: false,
      deleted: false
    };
    if (propertyId) {
      if (!isValidObjectId(propertyId)) {
        return NextResponse.json({ message: "Invalid propertyId" }, { status: 400 });
      }
      filter.propertyId = propertyId;
    }
    if (unitId) {
      if (!isValidObjectId(unitId)) {
        return NextResponse.json({ message: "Invalid unitId" }, { status: 400 });
      }
      filter.unitId = unitId;
    }

    const bookings = await BookingModel.find(filter)
    .populate("userId")
    // .populate("unit");
    return NextResponse.json(bookings);
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to fetch bookings", details: err.message },
      { status: 500 }
    );
  }
}


export async function POST(request) {
  try {
    await connectMongoDB();
    const body = await request.json();

    const user = getTokenValue(request);
    if (!user?.businessId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const result = await createBooking(user.businessId, body);
    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to add booking", details: err.message },
      { status: 400 }
    );
  }
}

// PUT update booking
export async function PUT(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ message: "Invalid booking ID" }, { status: 400 });
    }

    await connectMongoDB();
    const user = getTokenValue(request);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const body = await request.json();

    const existingBooking = await BookingModel.findOne({ _id: id, businessId: user.businessId }).populate("unitId")

    if (!existingBooking) {
      return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    }

    const unit = existingBooking?.unitId

    if (existingBooking.status === BookingStatus.CHECKED_OUT && body.status && body.status !== BookingStatus.CHECKED_OUT) {
      const limitMessage = await tenantLimitMessage(existingBooking.propertyId);
      if (limitMessage) return NextResponse.json({ message: limitMessage, code: "PLAN" }, { status: 403 });
    }

    body.nextBillingDate = null;

    if (body.status === BookingStatus.CHECKED_IN && unit.frequency) {
      const checkInDate = new Date(body.checkIn);
      const checkOutDate = body?.checkOut ? new Date(body.checkOut) : null;
      body.nextBillingDate = nextBillingDateAfter(checkInDate, unit.frequency);
      if (checkOutDate && checkOutDate < body.nextBillingDate) {
        body.nextBillingDate = undefined;
      }
    }

    const updatedBooking = await BookingModel.findOneAndUpdate({ _id: id, businessId: user.businessId }, body, { new: true });

    if (!updatedBooking) {
      return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    }

    if (unit.noOfSlots > 1 && updatedBooking.status === BookingStatus.CHECKED_OUT) {
      await UnitModel.findByIdAndUpdate(updatedBooking.unitId,
        {
          $inc: { currentBooking: -1 },
          $pull: { Bookings: updatedBooking._id },
          status: unit.currentBooking - 1 === 0 ? UnitStatus.AVAILABLE : UnitStatus.PARTIALLY_BOOKED
        });
    }

    if (unit.noOfSlots === 1 && updatedBooking.status === BookingStatus.CHECKED_OUT) {
      await UnitModel.findByIdAndUpdate(updatedBooking.unitId, {
        status: UnitStatus.AVAILABLE,
        $inc: { currentBooking: -1 },
        $pull: { Bookings: updatedBooking._id }
      });
    }

    if (updatedBooking.status !== BookingStatus.CHECKED_OUT && termsChanged(existingBooking, updatedBooking)) {
      // New rent, advance or start date: the tenant is asked to accept the new terms.
      try {
        const previous = await latestAgreement(id);
        if (previous) {
          const [property, business, tenant] = await Promise.all([
            PropertyModel.findById(updatedBooking.propertyId),
            BusinessModel.findById(user.businessId),
            UserModel.findById(updatedBooking.userId),
          ]);
          await issueAgreement({ booking: updatedBooking, property, unit, business, tenant }, previous);
        }
      } catch (error) {
        console.error("Agreement for changed booking failed:", error);
      }
    }

    return NextResponse.json({ message: "Booking updated", updatedBooking });
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to update booking", details: err.message },
      { status: 400 }
    );
  }
}

// DELETE booking
export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ message: "Invalid booking ID" }, { status: 400 });
    }

    await connectMongoDB();
    const user = getTokenValue(request);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    const deleted = await BookingModel.findOneAndDelete({ _id: id, businessId: user.businessId });

    if (!deleted) {
      return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Booking deleted" });
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to delete booking", details: err.message },
      { status: 500 }
    );
  }
}
