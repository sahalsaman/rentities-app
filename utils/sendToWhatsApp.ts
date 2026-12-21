import { env } from "@/environment";
import { tenantPaymentLink } from "@/utils/tenantPaymentLink";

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

async function sendTemplate(
  phone: string,
  templateName: string,
  bodyParameters: WhatsAppTemplateParameter[],
  extraComponents: WhatsAppTemplateComponent[] = [],
  languageOverride?: string
) {
  const config = getMetaConfig();
  const { phoneNumberId, accessToken, apiVersion } = config;
  // Each approved template has its own language code; it must match exactly.
  const language = languageOverride || config.language;
  const response = await fetch(
    `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: formatPhone(phone),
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
      }),
    }
  );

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
