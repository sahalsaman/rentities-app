import mongoose, { Schema } from "mongoose";

/** Platform events for the SaaS admin console (new business, enquiry, subscription invoices...). */
const AdminNotificationSchema = new Schema(
  {
    type: { type: String, default: "info" }, // business | enquiry | invoice | info
    title: { type: String, required: true },
    message: String,
    href: String,
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.AdminNotification || mongoose.model("AdminNotification", AdminNotificationSchema);
