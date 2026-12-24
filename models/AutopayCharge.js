import mongoose, { Schema, Types } from "mongoose";

// One attempt to collect one invoice through Autopay.
const AutopayChargeSchema = new Schema(
  {
    mandateId: { type: Types.ObjectId, ref: "AutopayMandate", required: true, index: true },
    invoiceId: { type: Types.ObjectId, ref: "Invoice", required: true, index: true },
    businessId: { type: Types.ObjectId, ref: "Business", required: true },
    userId: { type: Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true }, // rupees
    status: { type: String, enum: ["processing", "paid", "failed"], default: "processing", index: true },
    orderId: { type: String, index: true },
    paymentId: { type: String },
    reason: { type: String },
  },
  { timestamps: true }
);

export default mongoose.models.AutopayCharge || mongoose.model("AutopayCharge", AutopayChargeSchema);
