"use client";

import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Edit, Send } from "lucide-react";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";

const statusColor = {
  PAID: "bg-primary-soft text-primary",
  PENDING: "bg-warning-soft text-warning",
  FAILED: "bg-danger-soft text-red-800",
};

export default function SubscriptionPaymentCard({ invoice }: any) {
  const property = localStorageServiceSelectedOptions.getItem()?.property;

  return (
    <Card className="py-4">
      <CardContent className="px-4">
        <CardTitle className="text-lg font-semibold flex justify-between">
          <span>
            {property?.currency}
            {invoice.total_price?.toLocaleString()}
          </span>
        </CardTitle>

        <p className="text-muted-foreground text-sm">
          {new Date(invoice.startDate).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </p>

        <p className="text-foreground text-xs">#{invoice._id}</p>

        <div className="flex justify-between items-center mt-4">
          {/* <span
            className={`px-2 py-1 rounded-md text-xs font-medium ${
              statusColor[invoice.status] || "bg-muted text-foreground"
            }`}
          >
            {invoice.status}
          </span> */}

          <div className="flex gap-2">
            {invoice.status !== "PAID" && (
              <Button size="icon" variant="blue">
                <Send className="w-4 h-4" />
              </Button>
            )}

            <Button size="icon" variant="outline">
              <Edit className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
