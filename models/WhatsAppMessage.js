import mongoose, { Schema } from "mongoose";

// One row per WhatsApp message id. Inbound rows stop a redelivered webhook from running twice;
// outbound rows keep Meta's delivery result, including the reason a message was dropped.
// Message text is deliberately not stored. Rows delete themselves after 90 days.
const WhatsAppMessageSchema = new Schema(
  {
    waMessageId: { type: String, required: true, unique: true },
    direction: { type: String, enum: ["in", "out"], required: true },
    phoneLast4: { type: String },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
    failedAt: { type: Date },
    errorCode: { type: Number },
    errorMessage: { type: String },
  },
  { timestamps: true }
);
WhatsAppMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.models.WhatsAppMessage || mongoose.model("WhatsAppMessage", WhatsAppMessageSchema);
