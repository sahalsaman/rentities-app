import mongoose, { Schema, Types } from "mongoose";

// What the assistant is waiting for from one person: the next answer in a flow, or a Yes/No.
// One per person and channel; it expires on its own so an old "Yes" can never trigger anything.
const AssistantSessionSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    channel: { type: String, enum: ["whatsapp", "app"], required: true },
    flow: { type: String, required: true },
    // Matches the id on the confirm button, so a button from an older message is ignored.
    nonce: { type: String, required: true },
    data: { type: Schema.Types.Mixed, default: {} },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, minimize: false }
);
AssistantSessionSchema.index({ userId: 1, channel: 1 }, { unique: true });
AssistantSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.AssistantSession || mongoose.model("AssistantSession", AssistantSessionSchema);
