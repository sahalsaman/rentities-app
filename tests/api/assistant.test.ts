import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UserModel from "@/models/User";
import InvoiceModel from "@/models/Invoice";
import PropertyModel from "@/models/Property";
import SessionModel from "@/models/AssistantSession";
import MessageModel from "@/models/WhatsAppMessage";
import { BusinessModel } from "@/models/Business";
import { POST as assistant } from "@/app/api/assistant/route";
import { POST as webhook } from "@/app/api/webhook/whatsapp/route";
import { jsonFetch, makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/AssistantSession", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/WhatsAppMessage", async () => ({ default: { ...(await import("../helpers/mocks")).makeModel(), updateOne: vi.fn() } }));
vi.mock("@/models/Business", async () => {
  const { makeModel } = await import("../helpers/mocks");
  return { BusinessModel: makeModel(), SubscriptionPaymentModel: makeModel() };
});

const User = vi.mocked(UserModel) as any;
const Invoice = vi.mocked(InvoiceModel) as any;
const Property = vi.mocked(PropertyModel) as any;
const Session = vi.mocked(SessionModel) as any;
const Message = vi.mocked(MessageModel) as any;
const Business = vi.mocked(BusinessModel) as any;

const businessId = oid();
const propertyId = oid();
const owner = { _id: oid(), firstName: "Sahal", role: "Owner", businessId, phone: "9000000001", countryCode: "+91" };
const invoice = {
  _id: oid(), invoiceId: "INV-1", amount: 7500, type: "Rent", status: "Overdue", dueDate: new Date(Date.now() - 3 * 86_400_000), propertyId,
  unitId: { name: "101" }, bookingId: { _id: oid(), userId: { firstName: "Asha", lastName: "Menon", phone: "9876543210", countryCode: "+91" } },
};

beforeEach(() => {
  Business.findById.mockReturnValue(query({ name: "Green", subscription: { status: "active" } }));
  Property.find.mockReturnValue(query([{ _id: propertyId, name: "Green Villa", status: "Active" }]));
  Invoice.find.mockReturnValue(query([invoice]));
  Session.findOne.mockReturnValue(query(null));
});

describe("POST /api/assistant", () => {
  const ask = async (body: unknown, user: any = owner) => {
    User.findOne.mockReturnValue(query(user));
    return assistant(makeRequest("/api/assistant", { method: "POST", body, token: signToken({ id: user._id, role: user.role, businessId }) }));
  };

  it("needs a signed-in, active account", async () => {
    expect((await assistant(makeRequest("/api/assistant", { method: "POST", body: { text: "hi" } }))).status).toBe(401);
    User.findOne.mockReturnValue(query(null));
    expect((await assistant(makeRequest("/api/assistant", { method: "POST", body: {}, token: signToken({ id: oid(), role: "Owner" }) }))).status).toBe(401);
  });

  it("answers who hasn't paid from the owner's own business only", async () => {
    const reply = await (await ask({ text: "who hasn't paid?" })).json();
    expect(reply.text).toContain("1 tenant owes ₹7,500");
    expect(reply.text).toContain("Asha Menon (101): ₹7,500, 3 days late");
    expect(Invoice.find.mock.calls[0][0]).toMatchObject({ businessId, propertyId: { $in: [propertyId] }, deleted: false });
  });

  it("limits a manager to their properties", async () => {
    const manager = { ...owner, _id: oid(), role: "Manager" };
    await ask({ text: "who hasn't paid?" }, manager);
    expect(Property.find.mock.calls[0][0]).toMatchObject({ businessId, managers: manager._id });
  });

  it("asks before marking an invoice paid and changes nothing yet", async () => {
    const reply = await (await ask({ text: "Asha paid" })).json();
    expect(reply.buttons.map((b: any) => b.title)).toEqual(["Mark paid", "Cancel"]);
    expect(Invoice.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("marks it paid once on confirm; a second tap does nothing", async () => {
    Session.findOneAndDelete.mockReturnValueOnce(query({ flow: "paid", data: { invoiceId: invoice._id, method: "UPI", name: "Asha Menon" } })).mockReturnValueOnce(query(null));
    Invoice.findOneAndUpdate.mockResolvedValue({ amount: 7500 });
    expect((await (await ask({ replyId: "yes:abc" })).json()).text).toContain("marked paid");
    expect((await (await ask({ replyId: "yes:abc" })).json()).text).toContain("already used");
    expect(Invoice.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(Invoice.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ businessId, autopayStatus: { $ne: "processing" } });
  });

  it("won't mark an invoice paid while Autopay is collecting it", async () => {
    Invoice.find.mockReturnValue(query([{ ...invoice, autopayStatus: "processing" }]));
    expect((await (await ask({ text: "Asha paid" })).json()).text).toContain("Autopay is already collecting");
  });

  it("stops when the subscription has expired", async () => {
    Business.findById.mockReturnValue(query({ name: "Green", subscription: { status: "expired" } }));
    expect((await (await ask({ text: "who hasn't paid?" })).json()).text).toContain("expired");
    expect(Invoice.find).not.toHaveBeenCalled();
  });
});

describe("WhatsApp messages", () => {
  const deliver = (value: object, phoneNumberId = "test-phone-number-id") => {
    const raw = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneNumberId }, ...value } }] }],
    });
    const signature = `sha256=${crypto.createHmac("sha256", "wa-app-secret").update(raw).digest("hex")}`;
    return webhook(makeRequest("/api/webhook/whatsapp", { method: "POST", rawBody: raw, headers: { "x-hub-signature-256": signature } }));
  };
  const text = (body: string, from = "919000000001") => ({ messages: [{ id: `wamid.${body}`, from, type: "text", text: { body } }] });
  let fetchMock: ReturnType<typeof jsonFetch>;

  beforeEach(() => {
    fetchMock = jsonFetch({ messages: [{ id: "wamid.out" }] });
    vi.stubGlobal("fetch", fetchMock);
    User.find.mockReturnValue(query([owner]));
  });
  const sent = (i = 0) => JSON.parse((fetchMock.mock.calls as any)[i][1].body);

  it("answers a registered owner with buttons", async () => {
    expect((await deliver(text("who hasn't paid"))).status).toBe(200);
    expect(sent()).toMatchObject({ to: "919000000001", type: "interactive", interactive: { type: "button" } });
    expect(sent().interactive.body.text).toContain("₹7,500");
  });

  it("ignores a redelivered message", async () => {
    Message.create.mockRejectedValue(Object.assign(new Error("dup"), { code: 11000 }));
    expect((await deliver(text("again"))).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not match a foreign number that ends in an owner's digits", async () => {
    await deliver(text("who hasn't paid", "449000000001"));
    expect(sent().text.body).toContain("isn't registered");
    expect(Invoice.find).not.toHaveBeenCalled();
  });

  it("ignores messages for another phone number", async () => {
    await deliver(text("hi"), "some-other-number");
    expect(Message.create).not.toHaveBeenCalled();
  });

  it("keeps Meta's reason when a message is dropped", async () => {
    await deliver({ statuses: [{ id: "wamid.x", status: "failed", timestamp: "1798000000", recipient_id: "919876543210", errors: [{ code: 131049, title: "Not delivered" }] }] });
    expect((Message as any).updateOne.mock.calls[0][1].$set).toMatchObject({ errorCode: 131049, errorMessage: "Not delivered" });
  });
});
