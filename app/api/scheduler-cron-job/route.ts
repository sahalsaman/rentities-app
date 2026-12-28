import connectMongoDB from "@/lib/db";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import { BookingStatus, InvoiceStatus, RentAmountType, UnitStatus, SubscritptionPlan, SubscritptionStatus, SubscritptionPaymentStatus } from "@/utils/contants";
import { computeBusinessBill, getPricing, type Pricing } from "@/lib/subscription-billing";
import { notifyAdmin } from "@/lib/admin-notify";
import { sendInvoiceToWhatsApp } from "@/utils/sendToWhatsApp";
import { NextResponse } from "next/server";
import { BusinessModel, SubscriptionPaymentModel } from "@/models/Business";
import { calculateDueDate, nextBillingDateAfter } from "@/utils/functions";
import UnitModel from "@/models/Unit";
import { planAllows } from "@/lib/plan-access";
import { whatsappRentInvoiceOn } from "@/lib/property-reminders";
import { runAutopay } from "@/lib/autopay";

export async function GET(request: Request) {

  const cronSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectMongoDB();
    // new invoice generating
    await generateInvoice()
    // Collect rent by UPI Autopay first, so those tenants aren't also asked to pay by hand
    try {
      await runAutopay();
    } catch (error) {
      console.error("Autopay job error:", error);
    }
    // send overdue message
    await sendOverdueMessage()
    // daily collected mount payout to business

    await handleCheckout()

    await generateSubscriptionPayment()

    console.log("cron job is working well.........", new Date());

    return NextResponse.json({ message: "working successfully" });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ message: "Error cron job working" }, { status: 500 });
  }
}



/** The owner's own switch and the property's plan must both allow the message. */
const canSendRentInvoice = (pricing: Pricing, property: any) =>
  whatsappRentInvoiceOn(property) && planAllows(pricing, property, "whatsappRentInvoice");

const generateInvoice = async () => {
  const pricing = await getPricing();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const bookings = await BookingModel.find({
    disabled: false,
    deleted: false,
    status: BookingStatus.CHECKED_IN,
    nextBillingDate: { $gte: startOfDay, $lte: endOfDay },
  }).populate('businessId').populate('propertyId').populate('userId');

  for (const booking of bookings) {

    const lastInvoice = await InvoiceModel.findOne({
      businessId: booking.businessId,
      bookingId: booking._id,
      propertyId: booking.propertyId,
    }).sort({ createdAt: -1 });

    let carryForwarded = 0;

    // An invoice Autopay is collecting right now is not carried forward, or it would be charged twice.
    if (lastInvoice && lastInvoice.status !== InvoiceStatus.PAID && lastInvoice.autopayStatus !== "processing") {
      carryForwarded = lastInvoice.balance || 0;
      lastInvoice.status = InvoiceStatus.CARRY_FORWARDED; // You can add a new status if needed
      await lastInvoice.save();
    }

    const dueDate = calculateDueDate(booking?.frequency)

      const invoiceCount = await InvoiceModel.find({
      businessId: booking.businessId,
      bookingId: booking._id,
      propertyId: booking.propertyId,
    }).countDocuments();
    
    const invoiceId = `INV-${booking?.code}-${invoiceCount+1}-RENT`;

    let new_amount = booking.amount + carryForwarded
    const newInvoice = await InvoiceModel.create({
      businessId: booking.businessId?._id,
      bookingId: booking._id,
      propertyId: booking.propertyId,
      unitId: booking.unitId,
      invoiceId,
      amount: new_amount, // Add unpaid amount to current invoice
      balance: new_amount,
      carryForwarded,
      type: RentAmountType.RENT,
      dueDate,
      status: InvoiceStatus.PENDING,

    });

    let nextBillingDate = nextBillingDateAfter(booking.checkIn || booking.nextBillingDate, booking.frequency, endOfDay)
    await BookingModel.findByIdAndUpdate(booking._id, {
      nextBillingDate,
      lastInvoiceId: newInvoice._id
    })
    if (canSendRentInvoice(pricing, booking.propertyId)) await sendInvoiceToWhatsApp(booking, new_amount, invoiceId, dueDate);
  }
  console.log("cron handle nvoice working.........", new Date());
}

const sendOverdueMessage = async () => {
  const pricing = await getPricing();
  const invoices = await InvoiceModel.find({ disabled: false, status: InvoiceStatus.PENDING, autopayStatus: { $ne: "processing" } }).populate({
    path: "bookingId",
    populate: {
      path: "userId",
      model: "User",
    },
  }).populate('propertyId');

  if (invoices.length > 0) {
    for (const invoice of invoices) {
      const dueDate = new Date(invoice.dueDate);
      const today = new Date();

      if (dueDate < today) {
        invoice.status = InvoiceStatus.OVERDUE;
        await invoice.save();
      }
      let booking = invoice?.bookingId

      if (canSendRentInvoice(pricing, invoice.propertyId)) await sendInvoiceToWhatsApp(booking, invoice.amount, invoice.invoiceId, dueDate);

    }
  }
  console.log("cron sendOverdueMessage working.........", new Date());
}

const handleCheckout = async () => {

  // 🕓 Get today's date (midnight)
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 🕓 Get tomorrow's date to match same-day checkouts
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  // 1️⃣ Find all active bookings whose checkout date is today
  const dueForCheckout = await BookingModel.find({
    status: BookingStatus.CHECKED_IN,
    checkOut: { $gte: today, $lt: tomorrow },
  });

  if (dueForCheckout.length === 0) {
    return NextResponse.json({ message: "No checkouts due today" });
  }

  for (const booking of dueForCheckout) {
    // Update booking → CHECKED_OUT
    booking.status = BookingStatus.CHECKED_OUT;
    await booking.save();

    // 2️⃣ Update unit slots
    const unit = await UnitModel.findById(booking.unitId);
    if (!unit) continue;

    let updatedStatus = UnitStatus.AVAILABLE;
    let newCurrentBooking = Math.max(0, unit.currentBooking - 1);

    // if partially booked → check if more slots active
    if (newCurrentBooking > 0 && newCurrentBooking < unit.noOfSlots) {
      updatedStatus = UnitStatus.PARTIALLY_BOOKED;
    } else if (newCurrentBooking >= unit.noOfSlots) {
      updatedStatus = UnitStatus.BOOKED;
    }

    await UnitModel.findByIdAndUpdate(unit._id, {
      currentBooking: newCurrentBooking,
      status: updatedStatus,
      $pull: { Bookings: booking._id },
    });
  }

  return


}


/**
 * Monthly subscription invoice per business, priced per property type x units.
 * Runs every day but bills each business once per calendar month, so a missed run still catches up.
 * Properties still inside their type's free trial are billed at 0.
 */
const generateSubscriptionPayment = async () => {
  try {
    const pricing = await getPricing();
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const dueDate = new Date(now.getFullYear(), now.getMonth(), 10);

    const businesses = await BusinessModel.find({
      disabled: { $ne: true },
      deleted: { $ne: true },
      "subscription.status": { $in: [SubscritptionStatus.FREE, SubscritptionStatus.ACTIVE] },
    });

    let created = 0;
    let billed = 0;
    for (const org of businesses) {
      const sub = org.subscription;
      if (!sub) continue;

      // Legacy business-wide trial: wait until it ends. Per-type trials are handled per property line.
      if (sub.status === SubscritptionStatus.FREE && sub.trialEndsAt && new Date(sub.trialEndsAt) > now) continue;

      const alreadyBilled = await SubscriptionPaymentModel.exists({ businessId: org._id, startDate: monthStart });
      if (alreadyBilled) continue;

      const { lines, total } = await computeBusinessBill(org._id, pricing, now);
      const invoiceCount = await SubscriptionPaymentModel.countDocuments({ businessId: org._id });

      await SubscriptionPaymentModel.create({
        businessId: org._id,
        plan: SubscritptionPlan.PER_UNIT,
        invoiceNumber: `SUB-${String(org._id).slice(-6).toUpperCase()}-${invoiceCount + 1}`,
        status: total > 0 ? SubscritptionPaymentStatus.PENDING : SubscritptionPaymentStatus.PAID,
        startDate: monthStart,
        endDate: monthEnd,
        dueDate,
        currency: pricing.currency,
        lines,
        total_price: total,
        paymentMethod: sub.paymentMethod || "razorpay",
      });

      await BusinessModel.updateOne(
        { _id: org._id },
        {
          $set: {
            "subscription.plan": SubscritptionPlan.PER_UNIT,
            "subscription.status": SubscritptionStatus.ACTIVE,
            "subscription.lastPaymentDate": now,
            "subscription.nextBillingDate": monthEnd,
          },
        }
      );

      created += 1;
      billed += total;
      console.log(`Created subscription invoice for ${org.name}: ${pricing.currency}${total}`);
    }

    if (created > 0) {
      await notifyAdmin({
        type: "invoice",
        title: "Subscription invoices created",
        message: `${created} ${created === 1 ? "invoice" : "invoices"} for ${monthStart.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}, ${pricing.currency}${billed.toLocaleString("en-IN")} in total`,
        href: "/admin/payments",
      });
    }
  } catch (error) {
    console.error("Subscription billing cron error:", error);
  }
}
