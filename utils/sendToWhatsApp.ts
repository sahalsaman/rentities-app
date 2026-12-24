import { env } from "@/environment";
import { tenantPaymentLink } from "@/utils/tenantPaymentLink";
import type { AssistantReply } from "@/lib/assistant/types";

type WhatsAppTemplateParameter = { type: "text"; text: string };
type WhatsAppTemplateComponent = Record<string, unknown>;

// Graph API v21.0 is switched off on 21 Jan 2027; v25.0 is supported until July 2028.
const DEFAULT_API_VERSION = "v25.0";

function formatPhone(phone: string): string {
  return phone.replace(/\D/g, "").replace(/^00/, "");
}

function getMetaConfig() {
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    throw new Error(
      "Meta WhatsApp is not configured. Set WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN."
    );
  }

  return {
    phoneNumberId,
    accessToken,
    apiVersion: env.WHATSAPP_API_VERSION || DEFAULT_API_VERSION,
    language: env.WHATSAPP_TEMPLATE_LANGUAGE || "en_US",
  };
}

/** Sends one message through the Cloud API and throws with Meta's message and code on failure. */
async function postMessage(phone: string, message: Record<string, unknown>) {
  const { phoneNumberId, accessToken, apiVersion } = getMetaConfig();
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: formatPhone(phone),
      ...message,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: Error & { code?: number } = new Error(
      data?.error?.message || `Meta WhatsApp API returned ${response.status}`
    );
    error.code = data?.error?.code;
    throw error;
  }

  return data;
}

async function sendTemplate(
  phone: string,
  templateName: string,
  bodyParameters: WhatsAppTemplateParameter[],
  extraComponents: WhatsAppTemplateComponent[] = [],
  languageOverride?: string
) {
  const config = getMetaConfig();
  // Each approved template has its own language code; it must match exactly.
  const language = languageOverride || config.language;
  return postMessage(phone, {
    type: "template",
    template: {
      name: templateName,
      language: { code: language },
      ...(bodyParameters.length || extraComponents.length
        ? {
            components: [
              ...(bodyParameters.length ? [{ type: "body", parameters: bodyParameters }] : []),
              ...extraComponents,
            ],
          }
        : {}),
    },
  });
}

export async function sendOTPText(
  countryCode: string,
  phone: string,
  otp: string,
  _userName?: string
) {
  try {
    const response = await sendTemplate(
      `${countryCode}${phone}`,
      env.WHATSAPP_OTP_TEMPLATE_NAME || "rentities_login_otp",
      // Approved AUTHENTICATION template (en_US):
      //   body "OTP Code: {{1}}. This is your OTP code for {{2}}. ..." + "Copy code" URL button.
      // The button needs the code as its own parameter; leaving it out causes Meta error #131008.
      [
        { type: "text", text: otp },
        { type: "text", text: env.WHATSAPP_OTP_PURPOSE_TEXT || "Rentities login" },
      ],
      [
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: otp }],
        },
      ],
      env.WHATSAPP_OTP_TEMPLATE_LANGUAGE
    );
    console.log("WhatsApp OTP accepted by Meta.");
    return { success: true, messageId: response?.messages?.[0]?.id || null };
  } catch (error: any) {
    console.error("WhatsApp OTP error:", error?.message, error?.code);
    return { success: false, error: error?.message, code: error?.code };
  }
}

export async function sendInvoiceToWhatsApp(
  booking: any,
  amount: number,
  invoiceId: string,
  dueDate: Date
) {
  try {
    const dueDateStr = new Date(dueDate).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const tenantName = `${booking?.userId?.firstName || ""} ${booking?.userId?.lastName || ""}`.trim() || "Tenant";
    // No-login payment page on the website, keyed by the tenant's unguessable pay token.
    // The link is a body parameter (not a URL button), so changing it needs no Meta re-approval.
    const paymentLink = await tenantPaymentLink(booking?.userId);
    const response = await sendTemplate(
      `${booking?.userId?.countryCode || ""}${booking?.userId?.phone || ""}`,
      env.WHATSAPP_INVOICE_TEMPLATE_NAME || "rentities_invoice_due",
      [
        { type: "text", text: tenantName },
        { type: "text", text: invoiceId },
        { type: "text", text: `₹${amount}` },
        { type: "text", text: dueDateStr },
        { type: "text", text: paymentLink },
      ],
      [],
      // The approved rentities_invoice_due (Utility) template is in "en", not "en_US".
      env.WHATSAPP_INVOICE_TEMPLATE_LANGUAGE
    );
    console.log("WhatsApp invoice notification accepted by Meta.");
    return { success: true, messageId: response?.messages?.[0]?.id || null };
  } catch (error: any) {
    console.error("WhatsApp invoice notification error:", error?.message);
    return { success: false, error: error?.message, code: error?.code };
  }
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * Sends an assistant reply as free-form text, reply buttons or a list. Meta only allows these within
 * 24 hours of the person's last message, which always holds when answering an incoming one.
 */
export async function sendAssistantReply(phone: string, reply: AssistantReply) {
  try {
    const { text, buttons, list } = reply;
    const interactive = Boolean(buttons?.length || list?.rows.length);
    // Button messages allow 1,024 characters; longer answers go first as plain text.
    const splitText = interactive && text.length > 1000;
    if (!interactive || splitText) {
      await postMessage(phone, { type: "text", text: { body: clip(text, 4096), preview_url: false } });
      if (!interactive) return { success: true };
    }
    const body = { text: splitText ? "What next?" : text };
    const action = buttons?.length
      ? { buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: clip(b.title, 20) } })) }
      : {
          button: clip(list!.button, 20),
          sections: [
            {
              title: "Options",
              rows: list!.rows.slice(0, 10).map((r) => ({
                id: r.id,
                title: clip(r.title, 24),
                ...(r.description ? { description: clip(r.description, 72) } : {}),
              })),
            },
          ],
        };
    await postMessage(phone, {
      type: "interactive",
      interactive: { type: buttons?.length ? "button" : "list", body, action },
    });
    return { success: true };
  } catch (error: any) {
    console.error("WhatsApp assistant reply error:", error?.message, error?.code);
    return { success: false, error: error?.message };
  }
}
