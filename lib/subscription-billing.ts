import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import { PropertyType } from "@/utils/contants";

/** Server-only helpers for per-property-type subscription billing. */

export const DEFAULT_TRIAL_DAYS = 14;

export type TypePrice = { propertyType: string; unitPrice: number };
export type Pricing = { prices: TypePrice[]; trialDays: number; currency: string };
export type BillLine = {
  propertyId: string;
  propertyName: string;
  propertyType: string;
  unitPrice: number;
  units: number;
  amount: number;
};

/** Returns the price list with every PropertyType present (missing types priced at 0). */
export async function getPricing(): Promise<Pricing> {
  const doc: any = await SubscriptionPricingModel.findOne({ key: "default" }).lean();
  const stored = new Map<string, number>((doc?.prices || []).map((p: TypePrice) => [p.propertyType, Number(p.unitPrice) || 0]));
  return {
    prices: Object.values(PropertyType).map((type) => ({ propertyType: type, unitPrice: stored.get(type) ?? 0 })),
    trialDays: doc?.trialDays ?? DEFAULT_TRIAL_DAYS,
    currency: doc?.currency || "₹",
  };
}

/** One line per active property: price for its type x number of units. */
export async function computeBusinessBill(businessId: unknown, pricing: Pricing) {
  const priceFor = new Map(pricing.prices.map((p) => [p.propertyType, p.unitPrice]));
  const properties: any[] = await PropertyModel.find({ businessId, deleted: { $ne: true }, disabled: { $ne: true } })
    .select("name category")
    .lean();
  const unitCounts: any[] = await UnitModel.aggregate([
    { $match: { propertyId: { $in: properties.map((p) => p._id) }, deleted: { $ne: true }, disabled: { $ne: true } } },
    { $group: { _id: "$propertyId", units: { $sum: 1 } } },
  ]);
  const unitsByProperty = new Map(unitCounts.map((u) => [String(u._id), u.units as number]));

  const lines: BillLine[] = properties.map((property) => {
    const unitPrice = priceFor.get(property.category) ?? 0;
    const units = unitsByProperty.get(String(property._id)) ?? 0;
    return {
      propertyId: String(property._id),
      propertyName: property.name,
      propertyType: property.category,
      unitPrice,
      units,
      amount: unitPrice * units,
    };
  });
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return { lines, total };
}

/** Trial ends trialDays after the subscription (or business) started. */
export function trialEndsAt(startDate: Date | string | undefined, trialDays: number) {
  const start = startDate ? new Date(startDate) : new Date();
  const end = new Date(start);
  end.setDate(end.getDate() + trialDays);
  return end;
}
