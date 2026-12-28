import "@/models";
import mongoose from "mongoose";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import UnitModel from "@/models/Unit";
import UserModel from "@/models/User";
import Notification from "@/models/Notification";
import { BusinessModel } from "@/models/Business";
import { issueAgreement } from "@/lib/agreement";
import { planAllows, tenantLimitMessage } from "@/lib/plan-access";
import { getPricing } from "@/lib/subscription-billing";
import { whatsappRentInvoiceOn } from "@/lib/property-reminders";
import { sendInvoiceToWhatsApp } from "@/utils/sendToWhatsApp";
import { BookingStatus, InvoiceStatus, RentAmountType, UnitStatus, SubscritptionStatus, PropertyStatus } from "@/utils/contants";
import { calculateDueDate, nextBillingDateAfter } from "@/utils/functions";

/**
 * Creates a booking with its advance and first rent invoices, and fills the unit's slot.
 * Shared by POST /api/booking and the assistant's "add tenant". Returns { status, body } and
 * throws on database errors. `businessId` must come from the signed-in user, never from input.
 */
export async function createBooking(businessId, body) {
  if (!mongoose.Types.ObjectId.isValid(body.unitId)) {
    return { status: 400, body: { message: "Invalid unitId" } };
  }

  const unit = await UnitModel.findById(body.unitId).populate("propertyId")

  if (!unit || String(unit.businessId) !== String(businessId)) {
    return { status: 404, body: { message: "Unit not found for the given property" } };
  }

  if (unit.propertyId?.status !== PropertyStatus.ACTIVE) {
    return { status: 404, body: { message: "Property not active state" } };
  }

  if (unit.propertyId?.disabled) {
    return { status: 404, body: { message: "Property disabled, please contact rentities team" } };
  }
  if (unit.propertyId?.deleted) {
    return { status: 404, body: { message: "Property deleted, please contact rentities team" } };
  }

  if (!unit.status || (unit.status !== UnitStatus.AVAILABLE && unit.status !== UnitStatus.PARTIALLY_BOOKED)) {
    return { status: 404, body: { message: "Unit already booked" } };
  }

  const business = await BusinessModel.findById(unit.businessId);
  if (!business?.subscription || business?.subscription?.status === SubscritptionStatus.EXPIRED) {
    return { status: 403, body: { message: "Business subscription expired" } };
  }

  if (body.status !== BookingStatus.CHECKED_OUT) {
    const limitMessage = await tenantLimitMessage(unit.propertyId._id);
    if (limitMessage) return { status: 403, body: { message: limitMessage, code: "PLAN" } };
  }
  const pricing = await getPricing();

  let nextBillingDate = null;

  if (body.status === BookingStatus.CHECKED_IN && unit.frequency) {
    const checkInDate = new Date(body.checkIn);
    const checkOutDate = body?.checkOut ? new Date(body.checkOut) : null;
    nextBillingDate = nextBillingDateAfter(checkInDate, unit.frequency);
    if (checkOutDate && checkOutDate < nextBillingDate) {
      nextBillingDate = undefined;
    }
  }

  function generateRandomCode() {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async function generateUniqueCode() {
    let code;
    let exists = true;

    while (exists) {
      code = generateRandomCode();
      exists = await BookingModel.exists({ code });
    }

    return code;
  }
  const code = await generateUniqueCode();

  const userData = await UserModel.findById(body.userId);

  if (!userData) {
    return { status: 404, body: { message: "User not found" } };
  }

  // 1️⃣ Create booking
  const booking = await BookingModel.create({
    ...body,
    propertyId: unit?.propertyId?._id,
    nextBillingDate,
    frequency: unit.frequency,
    businessId: unit.businessId,
    code,
    userId: userData._id,
  });
  await Notification.create({
    businessId: unit.businessId,
    userId: userData._id,
    title: "Booking confirmed",
    message: `Your booking for ${unit.propertyId?.name || "your property"} has been created.`,
    href: "/user/property",
  });

  if (booking.status !== BookingStatus.CHECKED_OUT && planAllows(pricing, unit.propertyId, "rentalAgreement")) {
    // The booking stands without it: the owner can send the agreement again from the tenant's page.
    try {
      await issueAgreement({ booking, property: unit.propertyId, unit, business, tenant: userData }, body);
    } catch (error) {
      console.error("Agreement for new booking failed:", error);
    }
  }

  const dueDate = calculateDueDate(booking?.frequency)

  // 2️⃣ Generate invoices for this booking
  const invoices = [];

  // --- Advance Payment Invoice ---
  if (booking.advanceAmount && booking.advanceAmount > 0) {

    let invoiceId = `INV-${booking?.code}-01-ADV`
    invoices.push({
      businessId: unit.businessId,
      bookingId: booking._id,
      propertyId: booking.propertyId,
      unitId: booking.unitId,
      invoiceId: invoiceId, // generate ID
      amount: booking.advanceAmount,
      balance: booking.advanceAmount,
      type: RentAmountType.ADVANCE,
      status: InvoiceStatus.PENDING,
      dueDate: dueDate || new Date(),
    });

  }

  // --- First Rent Invoice ---
  if (booking.amount && booking.amount > 0) {
    let invoiceId = `INV-${booking?.code}-02-RENT`

    invoices.push({
      businessId: unit.businessId,
      bookingId: booking._id,
      propertyId: booking.propertyId,
      unitId: booking.unitId,
      invoiceId: invoiceId, // generate ID
      amount: booking.amount,
      balance: booking.amount,
      type: RentAmountType.RENT,
      status: InvoiceStatus.PENDING,
      dueDate: dueDate || new Date(),
    });

  }

  if (invoices.length > 0) {
    const created = await InvoiceModel.insertMany(invoices);
    // Wait for the sends: serverless hosts can freeze the function as soon as the response is returned.
    if (whatsappRentInvoiceOn(unit.propertyId) && planAllows(pricing, unit.propertyId, "whatsappRentInvoice")) {
      await Promise.allSettled(
        created.map((i) => sendInvoiceToWhatsApp({ code, userId: userData }, i.amount, i.invoiceId, dueDate))
      );
    }
    // insertMany returns the saved documents; the plain objects above have no _id.
    await BookingModel.findByIdAndUpdate(booking._id, { lastInvoiceId: created[created.length - 1]._id });
  }

  if (unit.noOfSlots >= 1 && unit.currentBooking < unit.noOfSlots && (booking.status === BookingStatus.CHECKED_IN || booking.status === BookingStatus.BOOKED)) {
    await UnitModel.findByIdAndUpdate(booking.unitId,
      {
        $inc: { currentBooking: 1 },
        $addToSet: { Bookings: booking._id },
        status: unit.noOfSlots === 1 ? UnitStatus.BOOKED : unit.currentBooking + 1 === unit.noOfSlots ? UnitStatus.BOOKED : UnitStatus.PARTIALLY_BOOKED,
      });
  }

  return { status: 201, body: { message: "Booking & invoices created", booking, invoices } };
}
