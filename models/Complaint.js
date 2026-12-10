import mongoose, { Schema, Types } from "mongoose";
import { ComplaintStatus } from "@/utils/contants";

// A tenant's complaint about their stay, answered by the property's owner or manager.
const ComplaintResponseSchema = new Schema(
  {
    authorId: { type: Types.ObjectId, ref: "User", required: true },
    authorName: { type: String },
    fromTenant: { type: Boolean, required: true, default: false },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

const ComplaintSchema = new Schema(
  {
    businessId: { type: Types.ObjectId, ref: "Business", required: true, index: true },
    propertyId: { type: Types.ObjectId, ref: "Property", required: true },
    unitId: { type: Types.ObjectId, ref: "Unit" },
    bookingId: { type: Types.ObjectId, ref: "Booking" },
    userId: { type: Types.ObjectId, ref: "User", required: true, index: true },
    category: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    status: { type: String, enum: Object.values(ComplaintStatus), default: ComplaintStatus.OPEN },
    responses: [ComplaintResponseSchema],
    resolvedAt: { type: Date },
    deleted: { type: Boolean, required: true, default: false },
  },
  { timestamps: true }
);

const ComplaintModel = mongoose.models.Complaint || mongoose.model("Complaint", ComplaintSchema);
export default ComplaintModel;
