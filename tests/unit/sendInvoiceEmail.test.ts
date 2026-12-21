import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "@/environment";
import { isEmailConfigured, sendInvoiceEmail } from "@/utils/sendInvoiceEmail";
import { jsonFetch } from "../helpers/mocks";

function invoice(overrides: Record<string, any> = {}) {
  return {
    invoiceId: "INV-AB12CD-02-RENT",
    amount: 12500,
    type: "Rent",
    status: "Pending",
    dueDate: "2027-03-05T00:00:00Z",
    bookingId: { code: "AB12CD", userId: { firstName: "Asha", lastName: "Menon", email: "asha@example.test", payToken: "PayTok_abcdefghij123456" } },
    propertyId: { name: "Green Villa", currency: "₹", businessId: { owner: { email: "owner@example.test" } } },
    unitId: { name: "101" },
    ...overrides,
  };
}

function sent(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) };
}

describe("sendInvoiceEmail", () => {
  const saved = { key: env.RESEND_API_KEY, from: env.RESEND_FROM_EMAIL, replyTo: env.RESEND_REPLY_TO };
  afterEach(() => {
    env.RESEND_API_KEY = saved.key;
    env.RESEND_FROM_EMAIL = saved.from;
    env.RESEND_REPLY_TO = saved.replyTo;
  });

  it("reports when Resend is not configured, without calling it", async () => {
    env.RESEND_API_KEY = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(isEmailConfigured()).toBe(false);
    const result = await sendInvoiceEmail(invoice());
    expect(result).toMatchObject({ success: false, status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a tenant with no email address", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await sendInvoiceEmail(invoice({ bookingId: { code: "X", userId: { firstName: "A" } } }));
    expect(result).toMatchObject({ success: false, status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a pending invoice with a Pay now link", async () => {
    const fetchMock = jsonFetch({ id: "email_1" });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendInvoiceEmail(invoice(), { idempotencyKey: "invoice-email/abc/1" });

    expect(result).toEqual({ success: true, id: "email_1", to: "asha@example.test" });
    const { url, headers, body } = sent(fetchMock);
    expect(url).toBe("https://api.resend.com/emails");
    expect(headers.Authorization).toBe("Bearer re_test_key");
    expect(headers["Idempotency-Key"]).toBe("invoice-email/abc/1");
    expect(body.from).toBe("Rentities <invoices@example.test>");
    expect(body.to).toEqual(["asha@example.test"]);
    expect(body.subject).toBe("Invoice #INV-AB12CD-02-RENT from Green Villa: ₹12,500 due 05 Mar 2027");
    expect(body.reply_to).toBe("owner@example.test");
    expect(body.html).toContain("Pay now");
    expect(body.html).toContain("https://site.example.test/user/PayTok_abcdefghij123456/payments");
    expect(body.html).toContain("Unit");
    expect(body.text).toContain("Pay here: https://site.example.test/user/PayTok_abcdefghij123456/payments");
    expect(body.tags).toEqual([{ name: "category", value: "invoice" }]);
  });

  it("sends a receipt, with no payment link, for a paid invoice", async () => {
    const fetchMock = jsonFetch({ id: "email_2" });
    vi.stubGlobal("fetch", fetchMock);
    await sendInvoiceEmail(invoice({ status: "Paid" }));
    const { headers, body } = sent(fetchMock);
    expect(body.subject).toBe("Receipt for invoice #INV-AB12CD-02-RENT from Green Villa");
    expect(body.html).toContain("Payment receipt");
    expect(body.html).not.toContain("Pay now");
    expect(headers["Idempotency-Key"]).toBeUndefined();
  });

  it("escapes HTML in tenant and property names", async () => {
    const fetchMock = jsonFetch({ id: "email_3" });
    vi.stubGlobal("fetch", fetchMock);
    await sendInvoiceEmail(
      invoice({
        bookingId: { code: "X", userId: { firstName: "<script>alert(1)</script>", email: "a@example.test" } },
        propertyId: { name: `Villa "One" & <b>Two</b>` },
      })
    );
    const { body } = sent(fetchMock);
    expect(body.html).not.toContain("<script>");
    expect(body.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(body.html).toContain("Villa &quot;One&quot; &amp; &lt;b&gt;Two&lt;/b&gt;");
  });

  it("prefers RESEND_REPLY_TO over the owner's email", async () => {
    env.RESEND_REPLY_TO = "support@example.test";
    const fetchMock = jsonFetch({ id: "email_4" });
    vi.stubGlobal("fetch", fetchMock);
    await sendInvoiceEmail(invoice());
    expect(sent(fetchMock).body.reply_to).toBe("support@example.test");
  });

  it("links to the signed-in invoices page when the tenant can't be identified", async () => {
    const fetchMock = jsonFetch({ id: "email_5" });
    vi.stubGlobal("fetch", fetchMock);
    await sendInvoiceEmail(invoice({ bookingId: { userId: { email: "a@example.test" } } }));
    expect(sent(fetchMock).body.text).toContain("Pay here: https://app.example.test/user/invoices");
  });

  it("returns 502 with Resend's message when Resend rejects the email", async () => {
    vi.stubGlobal("fetch", jsonFetch({ name: "validation_error", message: "Domain not verified" }, 403));
    const result = await sendInvoiceEmail(invoice());
    expect(result).toEqual({ success: false, status: 502, error: "Domain not verified" });
  });
});
