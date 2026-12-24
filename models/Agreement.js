import mongoose, { Schema, Types } from "mongoose";

/**
 * The rental agreement for one booking. The text is frozen when it is issued, and a change of terms
 * makes a new version, so what the tenant accepted can never be edited afterwards.
 */
const AgreementSchema = new Schema(
  {
    businessId: { type: Types.ObjectId, ref: "Business", required: true },
    bookingId: { type: Types.ObjectId, ref: "Booking", required: true },
    userId: { type: Types.ObjectId, ref: "User", required: true },
    version: { type: Number, required: true },
    status: { type: String, enum: ["pending", "accepted", "replaced"], default: "pending" },
    title: { type: String, required: true },
    clauses: [{ _id: false, heading: String, text: String }],
    noticeDays: { type: Number },
    otherTerms: { type: String },
    // SHA-256 of the title and clauses
    textHash: { type: String, required: true },
    // Proof of acceptance. The tenant signed in with a code sent to acceptedPhone on WhatsApp.
    acceptedAt: { type: Date },
    acceptedName: { type: String },
    acceptedPhone: { type: String },
    acceptedIp: { type: String },
    acceptedDevice: { type: String },
  },
  { timestamps: true }
);
AgreementSchema.index({ bookingId: 1, version: 1 }, { unique: true });

export default mongoose.models.Agreement || mongoose.model("Agreement", AgreementSchema);
