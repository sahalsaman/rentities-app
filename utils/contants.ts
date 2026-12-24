import { statusTone, toneClass } from "@/lib/status";
export enum UserRoles {
  OWNER = 'Owner',
  MANAGER = 'Manager',
  USER = 'User',
  ADMIN = 'Admin'
}


export enum PropertyType {
  COMMERCIAL_BUILDING = "Cmmercial Building",
  HOTEL = "Hotel",
  LODGE_ROOM = "Lodge/Unit",
  PG_HOSTEL = "PG/Hostel",
  HOUSE = "House",
  FLAT_APARTMENT = "Flat/Apartment",
  TURF = "Turf",
  CONFERENCE_HALL = "Conference Hall",
  AUDITORIUM = "Auditorium",
  GODOWN = "Godown",
  OFFICE_SPACE = "Office Unit",
  CO_WORKING_SPACE = "Co-Working Unit",
  LAND_SPACE = "Land Unit",
  REST_SPACE = "Rest Unit",
  RESORT = "Resort",
  DORMITORY="Dormitory",
}


// 📌 Property Status
export enum PropertyStatus {
  ACTIVE = "Active",
  INACTIVE = "Inactive",
  DRAFT = "Draft",
}

// 📌 Unit Status (inside property: unit, bed, hall, etc.)
export enum UnitStatus {
  AVAILABLE = "Available",
  PARTIALLY_BOOKED = "Partially Booked",
  MAINTENANCE = "Maintenance",
  BOOKED = "Booked",
}

// 📌 Booking Status
export enum BookingStatus {
  // PENDING = "Pending",
  BOOKED = "Booked",
  CHECKED_IN = "Checked-In",
  CHECKED_OUT = "Checked-Out",
  // CANCELLED = "Booking Cancelled",
}

// 📌 Invoice Status
export enum InvoiceStatus {
  PENDING = "Pending",
  PAID = "Paid",
  OVERDUE = "Overdue",
  // BALANCE = "Balance",
  // CANCELLED = "Cancelled",
  // REFUNDED = "Refunded",
  CARRY_FORWARDED = "Carry forwarded",
}

// 📌 Transaction Type
export enum TransactionType {
  RAZORPAY = "razorpay",
  MANUAL = "Manual",
  CREDIT = "Credit",
  DEBIT = "Debit",
  UPI = "UPI",
  BANK = "Bank",
}

export enum RentAmountType {
  ADVANCE = "Advance",
  RENT = "Rent",
}

export enum CurrencyType {
  INR = '₹',
  // AED = 'د.إ',
  // USD = '$',
  // EUR = '€',
  // GBP = '£',
}

export enum RentFrequency {
  DAY = 'Day',
  WEEK = 'Week',
  MONTH = 'Month',
  YEAR = 'Year',
}

export enum AnnouncementType {
  ALL = 'all',
  MANAGERS = 'managers',
  USERS = 'users',
}

export enum SubscritptionPlan {
  FREE = "free",
  BASIC = 'basic',
  PRO = 'pro',
  PER_UNIT = 'per-unit',
}

export enum SubscritptionStatus {
  FREE = "free",
  ACTIVE = 'active',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

export enum SubscritptionPaymentStatus {
  PENDING = "Pending",
  PAID = "Paid",
  OVERDUE = "Overdue",
}

export enum SubscriptionBillingCycle {
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export enum BankStatus {
  ACTIVE = "Active",
  INACTIVE = "Inactive",
}

export enum PaymentStatus {
  CREDIT = "Credit",
  DEBIT = "Debit",
}

export enum PaymentMethod {
  RAZORPAY = "razorpay",
  CASH = "cash",
  BANK_TRANSFER = "bank_transfer",
  UPI = "upi",
}

export enum PaymentType {
  RENT = "rent",
  ADVANCE = "advance",
  SERVICE = "service",
  REFUND = "refund",
}

export enum PaymentRecieverOptions {
  BANK = "Bank",
  UPIPHONE = "UPI Phone",
  UPIQR = "UPI QR",
  UPIID = "UPI ID",
}

export enum LeadStatus {
  NEW = "New",
  CONTACTED = "Contacted",
  PENDING = "Pending",
  REJECTED = "Rejected",
  CLOSED = "Closed"
}



export const FLAT_TYPES = ["1BHK", "2BHK", "3BHK", "4BHK", "5BHK"];


// utils/statusColors.ts
/**
 * @deprecated Use <StatusBadge status=... /> from components/ui/status-badge.
 * Kept for older call sites; colours now come from lib/status.ts so every status
 * looks the same everywhere (paid = green, pending = amber, overdue = red).
 */
export const statusColorMap: Record<string, string> = new Proxy({} as Record<string, string>, {
  get: (_target, key) => (typeof key === "string" ? toneClass[statusTone(key)] : undefined),
});




// 📌 Tenant complaint status
export enum ComplaintStatus {
  OPEN = "Open",
  IN_PROGRESS = "In progress",
  RESOLVED = "Resolved",
}

export const COMPLAINT_CATEGORIES = ["Maintenance", "Plumbing", "Electrical", "Cleaning", "Internet", "Water", "Security", "Noise", "Other"];
