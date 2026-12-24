import { expect, it, vi } from "vitest";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import { runAutopay } from "@/lib/autopay";
import { sendInvoiceToWhatsApp } from "@/utils/sendToWhatsApp";
import { GET } from "@/app/api/scheduler-cron-job/route";
import { makeRequest, oid, query } from "../helpers/mocks";

vi.mock("@/lib/autopay", () => ({ runAutopay: vi.fn() }));
vi.mock("@/utils/sendToWhatsApp", () => ({ sendInvoiceToWhatsApp: vi.fn() }));
vi.mock("@/lib/subscription-billing", () => ({ getPricing: vi.fn(async () => ({})), computeBusinessBill: vi.fn() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Business", async () => {
  const { makeModel, query } = await import("../helpers/mocks");
  return { BusinessModel: { ...makeModel(), find: vi.fn(() => query([])) }, SubscriptionPaymentModel: makeModel() };
});
const Booking = vi.mocked(BookingModel) as any;
const Invoice = vi.mocked(InvoiceModel) as any;

it("bills every booking due today, moves each to its next date, and doesn't carry forward an Autopay debit in progress", async () => {
  const make = () => ({ _id: oid(), businessId: { _id: oid() }, amount: 6000, frequency: "Month", code: "AB", checkIn: new Date("2026-01-10") });
  Booking.find.mockReturnValueOnce(query([make(), make()])).mockReturnValueOnce(query([]));
  Invoice.findOne.mockReturnValueOnce(query({ status: "Pending", balance: 500, autopayStatus: "processing", save: vi.fn() })).mockReturnValueOnce(query(null));
  Invoice.find.mockImplementation(() => ({ ...query([]), countDocuments: async () => 1 }));
  Invoice.create.mockImplementation(async (doc: any) => ({ _id: oid(), ...doc }));

  const res = await GET(makeRequest("/api/scheduler-cron-job", { headers: { authorization: "Bearer cron-secret" } }));

  expect(res.status).toBe(200);
  expect(Invoice.create).toHaveBeenCalledTimes(2);
  expect(Invoice.create.mock.calls[0][0]).toMatchObject({ amount: 6000, carryForwarded: 0 });
  expect(sendInvoiceToWhatsApp).toHaveBeenCalledTimes(2);
  const next = Booking.findByIdAndUpdate.mock.calls[0][1].nextBillingDate;
  expect(next.getTime()).toBeGreaterThan(Date.now());
  expect(next.getUTCDate()).toBe(10);
  expect(runAutopay).toHaveBeenCalled();
});
