"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { IBooking, IInvoice, IProperty } from "@/app/types";
import { Edit, Loader2, Mail, MessageCircle, Send, Trash } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { InvoiceStatus, statusColorMap } from "@/utils/contants";
import { app_config } from "@/app/app-config";

interface Props {
  invoice: IInvoice;
  property: IProperty
  onEdit: (invoice: IInvoice) => void;
  onDelete: (id: string) => void;
}

export default function InvoiceCard({ invoice, onEdit, onDelete, property }: Props) {
  const [emailing, setEmailing] = useState(false);
  const tenantEmail = (invoice?.bookingId as IBooking)?.userId?.email;

  async function sendInvoiceEmail() {
    if (!invoice._id || emailing) return;
    setEmailing(true);
    try {
      const res = await apiFetch(`/api/invoice/email?id=${invoice._id}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not send the email");
      toast.success(data?.message || "Invoice emailed");
    } catch (err: any) {
      toast.error(err?.message || "Could not send the email");
    } finally {
      setEmailing(false);
    }
  }

  function sendToWhatsappMesaage(invoice: IInvoice, property?: any) {
    const phone = invoice.bookingId?.whatsappCountryCode + invoice.bookingId?.whatsappNumber;

    const dueDate = new Date(invoice.dueDate).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    const message = `💼 *Payment Reminder*\n\nHello ${invoice?.bookingId?.userId?.firstName || "Customer"}, 👋\n\nThis is a friendly reminder that your *invoice* 🧾  
(ID: *${invoice.invoiceId}*) for an amount of *${property?.currency || "₹"}${invoice.amount}* is due on *${dueDate}*. 📅\n\nPlease make the payment at your earliest convenience to avoid any interruption in service. 💰  
\n\nThank you for your prompt attention! 🙏  
– *From ${property?.name || app_config.APP_NAME}*`;

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  }


  return (
    <Card className="py-4">
      <CardContent className="px-4">
        <CardTitle className="text-lg font-semibold flex justify-between">
        <p>
            <span> {(invoice?.bookingId as IBooking)?.userId?.firstName ?? ""} </span> 
          <span> {(invoice?.bookingId as IBooking)?.userId?.lastName ?? ""}</span>
        </p>
          <span>{property?.currency}{invoice.amount?.toLocaleString()}</span>
        </CardTitle>
        <p className="text-muted-foreground text-sm">   {invoice?.dueDate
          ? new Date(invoice.dueDate).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
          : "—"}</p>
        <p className="text-foreground text-xs">
          #{invoice?.invoiceId}</p>
        <div className="flex  justify-between items-end">

          <div >


            <span
              className={`px-2 py-1 rounded-md text-xs font-medium ${statusColorMap[invoice?.status ?? ""] || "bg-muted text-foreground"
                }`}
            >
              {invoice.status}
            </span>
          </div>
          <div className="flex gap-2">
            {invoice.status !== InvoiceStatus.PAID && <Button size="icon" variant="blue" onClick={() => sendToWhatsappMesaage(invoice,property)}>
              <Send className="w-4 h-4" />
            </Button>}
            <Button
              size="icon"
              variant="outline"
              onClick={sendInvoiceEmail}
              disabled={emailing}
              title={tenantEmail ? `Email invoice to ${tenantEmail}` : "Email invoice"}
              aria-label="Email invoice"
            >
              {emailing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            </Button>
            <Button size="icon" variant="outline" onClick={() => onEdit(invoice)}>
              <Edit className="w-4 h-4" />
            </Button>
            {/* <Button size="icon" variant="destructive" onClick={() => onDelete(invoice._id!)}>
            <Trash className="w-4 h-4" />
          </Button> */}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
