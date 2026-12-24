import mongoose, { Schema, Types } from "mongoose";

// A tenant's UPI Autopay approval for one booking. The UPI ID itself stays with Razorpay.
const AutopayMandateSchema = new Schema(
  {
    businessId: { type: Types.ObjectId, ref: "Business", required: true, index: true },
    propertyId: { type: Types.ObjectId, ref: "Property", required: true },
    bookingId: { type: Types.ObjectId, ref: "Booking", required: true, index: true },
    userId: { type: Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["pending", "active", "paused", "cancelled", "rejected"], default: "pending" },
    maxAmount: { type: Number, required: true }, // rupees, the most one debit can take
    customerId: { type: String, required: true, index: true },
    authOrderId: { type: String, required: true, unique: true },
    authAmount: { type: Number, required: true }, // rupees paid while approving
    authInvoiceId: { type: Types.ObjectId, ref: "Invoice" }, // empty when only the ₹1 check was charged
    authPaymentId: { type: String },
    refundedAt: { type: Date },
    tokenId: { type: String, index: true },
    activatedAt: { type: Date },
    endedAt: { type: Date },
    reason: { type: String },
  },
  { timestamps: true }
);

export default mongoose.models.AutopayMandate || mongoose.model("AutopayMandate", AutopayMandateSchema);
