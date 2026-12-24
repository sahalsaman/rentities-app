import { UserRoles } from '@/utils/contants';
import { safeUser } from '@/lib/identity';
import mongoose, { Schema, Types } from 'mongoose';

const UserSchema = new Schema(
  {
    // for admin login
    username: { type: String },
    password: { type: String },
    
    // common fields
    firstName: { type: String, required: true },
    lastName: { type: String },
    countryCode: { type: String, required: true, default: "+91" },
    phone: { type: String, required: function () { return this.role !== UserRoles.ADMIN; }, unique: true, sparse: true, index: true },
    email: { type: String },
    otp: { type: String },
    otpExpireTime: { type: Date },
    otpVerified: { type: Boolean, required: true, default: false },
    profileCompleted: { type: Boolean, required: true, default: false },
    role: {
      type: String,
      enum: UserRoles,
      required: true,
      default: UserRoles.USER
    },
    // owner or manager of the properties
    properties: [{ type: Types.ObjectId, ref: "Property" }],
    businessId: {type: Types.ObjectId,ref: "Business",},

    // tenant details
    address: { type: String },
    image: {
      id: String,
      url: String,
      delete_url: String
    },
    note: { type: String },
    verificationIdCard: { type: String },
    // For Aadhaar only the masked last 4 digits (see lib/identity.ts)
    verificationIdCardNumber: { type: String },
    // Aadhaar e-KYC result (see lib/kyc.ts)
    kyc: {
      status: { type: String, enum: ["pending", "verified", "failed"] },
      verificationId: { type: String },
      nameOnId: { type: String },
      last4: { type: String },
      reason: { type: String },
      consentAt: { type: Date },
      verifiedAt: { type: Date },
    },
    // Unguessable token for the public, no-login payment page: rentities.in/user/<payToken>/payments.
    // Set lazily the first time a payment link is sent (see utils/tenantPaymentLink.ts).
    payToken: { type: String, unique: true, sparse: true, index: true },

    disabled: { type: Boolean, required: true, default: false },
    deleted: { type: Boolean, required: true, default: false },
    remark: { type: String },
  },
  { timestamps: true }
);

// Every JSON answer that holds a user, also one nested in a booking, leaves out login secrets.
UserSchema.set('toJSON', { transform: (_doc, ret) => safeUser(ret) });

const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export default UserModel;
