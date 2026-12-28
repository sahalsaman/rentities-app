import mongoose, { Schema, Types } from "mongoose";
import { PropertyStatus } from "@/utils/contants";


const PropertySchema = new Schema(
  {
    businessId: { type: Types.ObjectId, ref: "Business", required: true },
    name: { type: String, required: true },
    description: String,
    amenities: [String],
    services: [String],
    images: [{
      id: String,
      url: String,
      delete_url: String
    }],
    videoUrl: [String],
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      lat: { type: Number },
      lng: { type: Number },
      gmapLink: { type: String },
      address: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      country: { type: String, default: "india" },
      zipCode: { type: String },
    },
    floor: { type: String },
    status: { type: String, default: PropertyStatus.AVAILABLE },
    category: { type: String, required: true },
    currency: { type: String, required: true },
    disabled: { type: Boolean, required: true, default: false },
    deleted: { type: Boolean, required: true, default: false },
    // Shown on the public website (rentities.in/properties). Older records without a value count as shown.
    displayOnSite: { type: Boolean, default: true },
    // Automatic reminders for this property's tenants (lib/property-reminders.ts). Older records without a value count as on.
    reminderSettings: {
      whatsappRentInvoice: { type: Boolean, default: true },
    },
    managers: [{ type: Types.ObjectId, ref: "User" }],
    selctedSelfRecieveBankOrUpi: { type: Types.ObjectId, ref: "SelfRecieveBankOrUpi", default: null },
    is_paymentRecieveSelf: { type: Boolean, default: true },
    // Admin-set special subscription price per unit; overrides the property type's price when set
    subscriptionUnitPrice: { type: Number, default: null, min: 0 },
    // Subscription plan the owner picked for this property (a planId of its type); empty means the type's default plan
    subscriptionPlanId: { type: String, default: null },
  },
  { timestamps: true }
);

const PropertyModel =
  mongoose.models.Property || mongoose.model("Property", PropertySchema);

export default PropertyModel;
