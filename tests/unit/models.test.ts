import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import InvoiceModel from "@/models/Invoice";
import BookingModel from "@/models/Booking";
import UnitModel from "@/models/Unit";
import UserModel from "@/models/User";

// Schema validation runs in memory: no database connection is opened.
const id = () => new mongoose.Types.ObjectId();

describe("Mongoose schemas", () => {
  it("Invoice requires its links, id, amount, type and due date", () => {
    const err = new InvoiceModel({}).validateSync();
    expect(Object.keys(err!.errors).sort()).toEqual(
      ["amount", "bookingId", "businessId", "dueDate", "invoiceId", "propertyId", "type", "unitId"].sort()
    );
  });

  it("Invoice defaults to Pending, manual, not deleted", () => {
    const invoice = new InvoiceModel({
      businessId: id(),
      bookingId: id(),
      propertyId: id(),
      unitId: id(),
      invoiceId: "INV-1",
      amount: 100,
      type: "Rent",
      dueDate: new Date(),
    });
    expect(invoice.validateSync()).toBeUndefined();
    expect(invoice.status).toBe("Pending");
    expect(invoice.paymentGateway).toBe("Manual");
    expect(invoice.deleted).toBe(false);
  });

  it("Invoice rejects unknown statuses and types", () => {
    const err = new InvoiceModel({ status: "Lost", type: "Tip" }).validateSync();
    expect(err!.errors.status).toBeDefined();
    expect(err!.errors.type).toBeDefined();
  });

  it("Booking, Unit and User schemas load and validate", () => {
    expect(new BookingModel({}).validateSync()).toBeDefined();
    expect(new UnitModel({}).validateSync()).toBeDefined();
    const user = new UserModel({ firstName: "Asha", phone: "9876543210", countryCode: "+91", role: "User" });
    expect(user.validateSync()?.errors?.role).toBeUndefined();
  });
});
