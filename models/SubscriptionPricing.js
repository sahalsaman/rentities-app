import mongoose, { Schema } from "mongoose";

/**
 * Platform subscription price list, set by the admin. One document only (key "default").
 * Each property type has a monthly price per unit, a description and feature list, a trial
 * length and a discount. A type with no price (or 0) is free.
 */
const TypePriceSchema = new Schema(
  {
    propertyType: { type: String, required: true },
    unitPrice: { type: Number, default: 0, min: 0 },
    description: { type: String, default: "" },
    features: [String],
    // A new property of this type is free for its first trialDays days
    trialDays: { type: Number, default: 0, min: 0 },
    // Percentage off the per-unit price
    discount: { type: Number, default: 0, min: 0, max: 100 },
  },
  { _id: false }
);

const SubscriptionPricingSchema = new Schema(
  {
    key: { type: String, default: "default", unique: true },
    prices: [TypePriceSchema],
    currency: { type: String, default: "₹" },
  },
  { timestamps: true }
);

const SubscriptionPricingModel =
  mongoose.models.SubscriptionPricing || mongoose.model("SubscriptionPricing", SubscriptionPricingSchema);

export default SubscriptionPricingModel;
