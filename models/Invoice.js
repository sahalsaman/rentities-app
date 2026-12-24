import mongoose, { Schema, Types } from 'mongoose';
import { InvoiceStatus, RentAmountType, TransactionType } from '@/utils/contants';
import { type } from 'os';

const InvoiceSchema = new Schema(
  {
    businessId: { type: Types.ObjectId, ref: "Business", required: true },
    bookingId: { type: Types.ObjectId, ref: "Booking", required: true },
    propertyId: { type: Types.ObjectId, ref: "Property", required: true },
    unitId: { type: Types.ObjectId, ref: "Unit", required: true },
    invoiceId: { type: String, required: true },  // Fixed: 'require' → 'required'
    amount: { type: Number, required: true },  // Added: required for consistency
    balance: { type: Number, default: 0 },  // Tracks remaining amount
    carryForwarded: { type: Number, default: 0 },  // Fixed spelling: 'carryForwerded' → 'carryForwarded'
    type: { type: String,enum:RentAmountType, required: true },  // Added: required (e.g., 'rent', 'advance')
    status: { type: String, enum: InvoiceStatus, default: InvoiceStatus.PENDING },
    dueDate: { type: Date, required: true },
    paymentGateway: { 
      type: String, 
      enum: TransactionType, 
      default: TransactionType.MANUAL 
    },  
    paymentId:{ type: String}, 
    paidAt:{type:Date},
    // "processing" while a UPI Autopay debit is on its way: the invoice must not be paid another way meanwhile.
    autopayStatus: { type: String, enum: ["processing", "failed", null], default: null },
    // Last WhatsApp reminder sent from the assistant, so the same tenant isn't messaged twice a day.
    lastReminderAt: { type: Date },
    disabled: { type: Boolean, required: true, default: false },
    deleted: { type: Boolean, required: true, default: false },
  },
  { timestamps: true }
);

// Indexes for performance (e.g., quick lookups by invoiceId or status)
InvoiceSchema.index({ invoiceId: 1 });
InvoiceSchema.index({ businessId: 1, status: 1 });
InvoiceSchema.index({ bookingId: 1 });

const InvoiceModel = mongoose.models.Invoice || mongoose.model('Invoice', InvoiceSchema);
export default InvoiceModel;