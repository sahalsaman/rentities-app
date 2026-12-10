import mongoose, { Schema } from "mongoose";

/**
 * Platform subscription price list, set by the admin. One document only (key "default").
 * Each property type has a monthly price per unit; a type with no price (or 0) is free.
 */
const TypePriceSchema = new Schema(
  {
    propertyType: { type: String, required: true },
    unitPrice: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const SubscriptionPricingSchema = new Schema(
  {
    key: { type: String, default: "default", unique: true },
    prices: [TypePriceSchema],
    trialDays: { type: Number, default: 14, min: 0 },
    currency: { type: String, default: "₹" },
  },
  { timestamps: true }
);

const SubscriptionPricingModel =
  mongoose.models.SubscriptionPricing || mongoose.model("SubscriptionPricing", SubscriptionPricingSchema);

export default SubscriptionPricingModel;
