import { app_config } from "@/app/app-config";
import { env } from "@/environment";
import { InvoiceStatus } from "@/utils/contants";
import { tenantPaymentLink } from "@/utils/tenantPaymentLink";

// Resend REST API: https://resend.com/docs/api-reference/emails/send-email
const RESEND_ENDPOINT = "https://api.resend.com/emails";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(date: Date | string | undefined) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function isEmailConfigured() {
  return Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

/**
 * Builds and sends an invoice email to the tenant on the booking.
 * Expects the invoice populated with bookingId.userId, propertyId and unitId.
 */
export async function sendInvoiceEmail(invoice: any, options: { idempotencyKey?: string } = {}) {
  const apiKey = env.RESEND_API_KEY;
  const from = env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    return { success: false as const, status: 503, error: "Email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL." };
  }

  const booking = invoice?.bookingId || {};
  const tenant = booking?.userId || {};
  const to = String(tenant?.email || "").trim();
  if (!to) {
    return { success: false as const, status: 400, error: "This tenant has no email address. Ask them to add one in their profile." };
  }

  const property = invoice?.propertyId || {};
  const unit = invoice?.unitId || {};
  const currency = property?.currency || "₹";
  const tenantName = `${tenant?.firstName || ""} ${tenant?.lastName || ""}`.trim() || "Tenant";
  const propertyName = property?.name || app_config.APP_NAME;
  const amount = `${currency}${Number(invoice?.amount || 0).toLocaleString("en-IN")}`;
  const dueDate = formatDate(invoice?.dueDate);
  const isPaid = invoice?.status === InvoiceStatus.PAID;
  const paymentLink = isPaid ? "" : await tenantPaymentLink(tenant);

  const subject = isPaid
    ? `Receipt for invoice #${invoice?.invoiceId} from ${propertyName}`
    : `Invoice #${invoice?.invoiceId} from ${propertyName}: ${amount} due ${dueDate}`;

  const row = (label: string, value: string) =>
    `<tr><td style="padding:8px 0;color:#64748b;font-size:14px">${escapeHtml(label)}</td><td style="padding:8px 0;text-align:right;font-size:14px;font-weight:600;color:#0f172a">${escapeHtml(value)}</td></tr>`;

  const html = `<!DOCTYPE html>
<html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
      <tr><td style="background:#1e3a8a;padding:24px;color:#ffffff">
        <div style="font-size:13px;opacity:.8">${escapeHtml(propertyName)}</div>
        <div style="font-size:22px;font-weight:700;margin-top:4px">${isPaid ? "Payment receipt" : "Rent invoice"}</div>
      </td></tr>
      <tr><td style="padding:24px">
        <p style="margin:0 0 16px;font-size:15px;color:#0f172a">Hello ${escapeHtml(tenantName)},</p>
        <p style="margin:0 0 20px;font-size:15px;color:#334155">${
          isPaid
            ? "Thank you. Your payment for the invoice below has been received."
            : "Here is your invoice. Please pay by the due date to avoid any interruption."
        }</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">
          ${row("Invoice", `#${invoice?.invoiceId || ""}`)}
          ${row("Type", String(invoice?.type || "rent"))}
          ${row("Property", propertyName)}
          ${unit?.name ? row("Unit", unit.name) : ""}
          ${row("Due date", dueDate)}
          ${row("Status", String(invoice?.status || ""))}
          ${row("Amount", amount)}
        </table>
        ${
          isPaid
            ? ""
            : `<div style="text-align:center;margin:28px 0 8px"><a href="${escapeHtml(paymentLink)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px">Pay now</a></div>`
        }
      </td></tr>
      <tr><td style="padding:16px 24px;background:#f8fafc;color:#94a3b8;font-size:12px;text-align:center">
        Sent via ${escapeHtml(app_config.APP_NAME)} · ${escapeHtml(app_config.PUBLIC_URL)}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  const text = [
    `Hello ${tenantName},`,
    "",
    isPaid ? "Your payment for this invoice has been received." : "Here is your invoice.",
    `Invoice: #${invoice?.invoiceId}`,
    `Property: ${propertyName}${unit?.name ? ` (${unit.name})` : ""}`,
    `Amount: ${amount}`,
    `Due date: ${dueDate}`,
    `Status: ${invoice?.status}`,
    isPaid ? "" : `Pay here: ${paymentLink}`,
  ].join("\n");

  const owner = property?.businessId?.owner;
  const replyTo = env.RESEND_REPLY_TO || owner?.email || undefined;

  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      tags: [{ name: "category", value: "invoice" }],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Resend invoice email error:", response.status, data?.name, data?.message);
    return { success: false as const, status: 502, error: data?.message || `Resend returned ${response.status}` };
  }
  return { success: true as const, id: data?.id as string, to };
}
