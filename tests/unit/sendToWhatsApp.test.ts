import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "@/environment";
import { sendInvoiceToWhatsApp, sendOTPText } from "@/utils/sendToWhatsApp";
import { jsonFetch } from "../helpers/mocks";

function sentRequest(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, init, body: JSON.parse(init.body as string) };
}

describe("sendOTPText", () => {
  it("sends the approved OTP template with the code in the body and the copy-code button", async () => {
    const fetchMock = jsonFetch({ messages: [{ id: "wamid.1" }] });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendOTPText("+91", "98765 43210", "123456");

    expect(result).toEqual({ success: true, messageId: "wamid.1" });
    const { url, init, body } = sentRequest(fetchMock);
    expect(url).toBe("https://graph.facebook.com/v25.0/test-phone-number-id/messages");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-whatsapp-token");
    expect(body.to).toBe("919876543210");
    expect(body.template.name).toBe("rentities_login_otp");
    expect(body.template.language.code).toBe("en_US");
    expect(body.template.components).toEqual([
      {
        type: "body",
        parameters: [
          { type: "text", text: "123456" },
          { type: "text", text: "Rentities login" },
        ],
      },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "123456" }] },
    ]);
  });

  it("returns Meta's error message and code instead of throwing", async () => {
    vi.stubGlobal(
      "fetch",
      jsonFetch({ error: { message: "(#131008) Required parameter is missing", code: 131008 } }, 400)
    );
    const result = await sendOTPText("+91", "9876543210", "123456");
    expect(result).toEqual({ success: false, error: "(#131008) Required parameter is missing", code: 131008 });
  });

  it("falls back to the HTTP status when Meta sends no JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad gateway", { status: 502 })));
    const result = await sendOTPText("+91", "9876543210", "123456");
    expect(result.success).toBe(false);
    expect(result.error).toBe("Meta WhatsApp API returned 502");
  });

  describe("without credentials", () => {
    const saved = env.WHATSAPP_ACCESS_TOKEN;
    afterEach(() => {
      env.WHATSAPP_ACCESS_TOKEN = saved;
    });

    it("fails without calling Meta", async () => {
      env.WHATSAPP_ACCESS_TOKEN = undefined;
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const result = await sendOTPText("+91", "9876543210", "123456");
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/not configured/);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe("sendInvoiceToWhatsApp", () => {
  const booking = { code: "AB12CD", userId: { firstName: "Asha", lastName: "Menon", countryCode: "+91", phone: "9876543210", payToken: "PayTok_abcdefghij123456" } };

  it("sends the invoice template with name, invoice id, amount, due date and payment link", async () => {
    const fetchMock = jsonFetch({ messages: [{ id: "wamid.2" }] });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendInvoiceToWhatsApp(booking, 7500, "INV-AB12CD-02-RENT", new Date("2027-03-05T00:00:00Z"));

    expect(result).toEqual({ success: true, messageId: "wamid.2" });
    const { body } = sentRequest(fetchMock);
    expect(body.to).toBe("919876543210");
    expect(body.template.name).toBe("rentities_invoice_due");
    // The approved invoice template is in "en", not "en_US".
    expect(body.template.language.code).toBe("en");
    expect(body.template.components).toEqual([
      {
        type: "body",
        parameters: [
          { type: "text", text: "Asha Menon" },
          { type: "text", text: "INV-AB12CD-02-RENT" },
          { type: "text", text: "₹7500" },
          { type: "text", text: "05 Mar 2027" },
          { type: "text", text: "https://site.example.test/user/PayTok_abcdefghij123456/payments" },
        ],
      },
    ]);
  });

  it("uses 'Tenant' when the tenant has no name", async () => {
    const fetchMock = jsonFetch({ messages: [{ id: "wamid.3" }] });
    vi.stubGlobal("fetch", fetchMock);
    await sendInvoiceToWhatsApp({ code: "X", userId: { countryCode: "+91", phone: "1" } }, 1, "INV", new Date());
    expect(sentRequest(fetchMock).body.template.components[0].parameters[0].text).toBe("Tenant");
  });

  it("falls back to the signed-in invoices page when the tenant can't be identified", async () => {
    const fetchMock = jsonFetch({ messages: [{ id: "wamid.4" }] });
    vi.stubGlobal("fetch", fetchMock);
    await sendInvoiceToWhatsApp({ code: "X", userId: { countryCode: "+91", phone: "1" } }, 1, "INV", new Date());
    expect(sentRequest(fetchMock).body.template.components[0].parameters[4].text).toBe("https://app.example.test/user/invoices");
  });

  it("reports a failure without throwing", async () => {
    vi.stubGlobal("fetch", jsonFetch({ error: { message: "Template not found", code: 132001 } }, 404));
    const result = await sendInvoiceToWhatsApp(booking, 100, "INV-1", new Date());
    expect(result).toMatchObject({ success: false, error: "Template not found", code: 132001 });
  });
});
