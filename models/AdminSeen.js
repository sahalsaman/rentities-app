import mongoose, { Schema, Types } from "mongoose";

/** How far each admin has seen each admin list. Records created after `seenAt` are new to that admin. */
const AdminSeenSchema = new Schema(
  {
    adminId: { type: Types.ObjectId, ref: "User", required: true },
    section: { type: String, required: true }, // a key of ADMIN_SECTIONS in lib/admin-new-items.ts
    seenAt: { type: Date, required: true },
  },
  { timestamps: true }
);
AdminSeenSchema.index({ adminId: 1, section: 1 }, { unique: true });

export default mongoose.models.AdminSeen || mongoose.model("AdminSeen", AdminSeenSchema);
