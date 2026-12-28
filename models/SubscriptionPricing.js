import mongoose, { Schema } from "mongoose";

/**
 * Platform subscription price list, set by the admin. One document only (key "default").
 * Each entry is one plan of a property type: a monthly price per unit, a description and feature
 * list, a trial length and a discount. A type can have several plans; one is its default, which a
 * property is billed on until the owner picks another. A plan with no price (or 0) is free.
 */
const TypePriceSchema = new Schema(
  {
    propertyType: { type: String, required: true },
    // Stable id of the plan within its property type; properties store it as subscriptionPlanId
    planId: { type: String, default: "" },
    name: { type: String, default: "" },
    isDefault: { type: Boolean, default: false },
    unitPrice: { type: Number, default: 0, min: 0 },
    description: { type: String, default: "" },
    features: [String],
    // Modules in this plan (keys from lib/plan-modules.ts). Missing means the admin has not set them yet.
    modules: { type: [String], default: undefined },
    // Limits of this plan; empty means no limit. Properties are counted per owner, units and tenants per property.
    maxProperties: { type: Number, default: null, min: 1 },
    maxUnits: { type: Number, default: null, min: 1 },
    maxTenants: { type: Number, default: null, min: 1 },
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
