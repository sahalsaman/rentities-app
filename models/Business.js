import mongoose, { Schema, Types } from "mongoose";
import { SubscriptionBillingCycle, SubscritptionPaymentStatus, SubscritptionPlan, SubscritptionStatus } from "@/utils/contants";

const SubscriptionPaymentSchema = new Schema(
  {
    businessId: { type: Types.ObjectId, ref: "Business", required: true },
    plan: { type: String, required: true },
    status: { type: String, enum: Object.values(SubscritptionPaymentStatus)},
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    // Legacy per-booking plans
    no_of_booking: { type: Number, default: 0 },
    plan_price: { type: Number, default: 0 },
    // Per-property-type billing: one line per property, prices frozen at billing time
    invoiceNumber: { type: String },
    dueDate: { type: Date },
    currency: { type: String, default: "₹" },
    lines: [
      {
        _id: false,
        propertyId: { type: Types.ObjectId, ref: "Property" },
        propertyName: String,
        propertyType: String,
        planId: String,
        planName: String,
        unitPrice: Number,
        units: Number,
        discount: Number, // percent
        specialPrice: Boolean,
        trial: Boolean,
        amount: Number,
      },
    ],
    total_price: { type: Number, required: true },
    paymentMethod: { type: String },
    paidAt: { type: Date },
    razorpay_orderId: String,
    razorpay_paymentId: String,
    razorpay_signature: String,
    razorpay_status: String,
  },
  { timestamps: true }
);

const BusinessSubscriptionSchema = new Schema({
  plan: { type: String, enum:SubscritptionPlan, required: true },
  planId: { type: String, required: true,default:"arp_subscription_trial" },
  status: { type: String, enum: Object.values(SubscritptionStatus), default: SubscritptionStatus.FREE },
  startDate: { type: Date, required: true },
  endDate: { type: Date },
  billingCycle: { type: String, enum: Object.values(SubscriptionBillingCycle), required: true,default: SubscriptionBillingCycle.MONTHLY },
  unitPrice: { type: Number, default: 0 },
  paymentMethod: { type: String, default: "razorpay" },
  trialEndsAt: Date,
  autoRenew: { type: Boolean, default: true },
  numberOfBookings: { type: Number, default: 0 },
  lastPaymentDate: Date,
  nextBillingDate: Date,
},
  { timestamps: true }
);

const vendorRazerpayAccountSchema = new Schema({
  balance: { type: Number, default: 0 },
  contact: {
    name: { type: String },
    email: { type: String },
    contact: { type: String },
    type: { type: String, default: "vendor" },
  },
  contact_id: { type: String },
  account_type: { type: String, default: "bank_account" },
  bank_account: {
    name: { type: String },
    ifsc: { type: String },
    account_number: { type: String },
  },
  fundAccountId: { type: String },
},
  { timestamps: true }
);

const BusinessSchema = new Schema(
  {
    name: { type: String, required: true },
    address: String,
    logo: String,
    owner: { type: Types.ObjectId, ref: "User", required: true },
    website: String,
    subscription: BusinessSubscriptionSchema,
    vendorRazerpayAccount: vendorRazerpayAccountSchema,
    selctedSelfRecieveBankOrUpi: { type: Types.ObjectId, ref: "SelfRecieveBankOrUpi" },
    is_paymentRecieveSelf: { type: Boolean },
    disabled: { type: Boolean, default: false },
    deleted: { type: Boolean, default: false },
    remark: { type: String },
  },
  { timestamps: true }
);

const BusinessModel = mongoose.models.Business || mongoose.model("Business", BusinessSchema);
const SubscriptionPaymentModel = mongoose.models.SubscriptionPayment || mongoose.model("SubscriptionPayment", SubscriptionPaymentSchema);

export { BusinessModel, SubscriptionPaymentModel };
