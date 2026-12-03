import { app_config } from "../../app-config";
import { env } from "../../environment";

type WhatsAppTemplateParameter = { type: "text"; text: string };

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
    apiVersion: env.WHATSAPP_API_VERSION || "v21.0",
    language: env.WHATSAPP_TEMPLATE_LANGUAGE || "en_US",
  };
}

async function sendTemplate(
  phone: string,
  templateName: string,
  bodyParameters: WhatsAppTemplateParameter[]
) {
  const { phoneNumberId, accessToken, apiVersion, language } = getMetaConfig();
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
          ...(bodyParameters.length
            ? {
                components: [
                  { type: "body", parameters: bodyParameters },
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
      // The approved Rentities template has two OTP placeholders.
      [{ type: "text", text: otp }, { type: "text", text: otp }]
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
    const paymentLink = `${app_config.PUBLIC_BASE_URL}/user/payment/${booking.code}`;
    const response = await sendTemplate(
      `${booking?.userId?.countryCode || ""}${booking?.userId?.phone || ""}`,
      env.WHATSAPP_INVOICE_TEMPLATE_NAME || "rentities_payment_reminder",
      [
        { type: "text", text: tenantName },
        { type: "text", text: invoiceId },
        { type: "text", text: `₹${amount}` },
        { type: "text", text: dueDateStr },
        { type: "text", text: paymentLink },
      ]
    );
    console.log("WhatsApp invoice notification accepted by Meta.");
    return { success: true, messageId: response?.messages?.[0]?.id || null };
  } catch (error: any) {
    console.error("WhatsApp invoice notification error:", error?.message);
    return { success: false, error: error?.message, code: error?.code };
  }
}
