import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import { PropertyType } from "@/utils/contants";

/** Server-only helpers for per-property-type subscription billing. */

export type TypePrice = {
  propertyType: string;
  unitPrice: number;
  description: string;
  features: string[];
  trialDays: number;
  discount: number; // percent off unitPrice
};
export type Pricing = { prices: TypePrice[]; currency: string };
export type BillLine = {
  propertyId: string;
  propertyName: string;
  propertyType: string;
  unitPrice: number;
  units: number;
  discount: number;
  specialPrice: boolean;
  trial: boolean;
  amount: number;
};

const clampPercent = (n: unknown) => Math.min(100, Math.max(0, Number(n) || 0));

/** Returns the price list with every PropertyType present (missing types are free with no extras). */
export async function getPricing(): Promise<Pricing> {
  const doc: any = await SubscriptionPricingModel.findOne({ key: "default" }).lean();
  const stored = new Map<string, any>((doc?.prices || []).map((p: any) => [p.propertyType, p]));
  return {
    prices: Object.values(PropertyType).map((type) => {
      const p = stored.get(type) || {};
      return {
        propertyType: type,
        unitPrice: Math.max(0, Number(p.unitPrice) || 0),
        description: p.description || "",
        features: Array.isArray(p.features) ? p.features.filter(Boolean) : [],
        trialDays: Math.max(0, Number(p.trialDays) || 0),
        discount: clampPercent(p.discount),
      };
    }),
    currency: doc?.currency || "₹",
  };
}

/**
 * One line per active property: price per unit x number of units.
 * - An admin special price on the property replaces the type price, and no discount applies to it.
 * - Otherwise the type's discount (percent) is taken off.
 * - A property still inside its type's trial (counted from when it was added) is billed 0.
 */
export async function computeBusinessBill(businessId: unknown, pricing: Pricing, billingDate = new Date()) {
  const typeFor = new Map(pricing.prices.map((p) => [p.propertyType, p]));
  const properties: any[] = await PropertyModel.find({ businessId, deleted: { $ne: true }, disabled: { $ne: true } })
    .select("name category createdAt subscriptionUnitPrice")
    .lean();
  const unitCounts: any[] = await UnitModel.aggregate([
    { $match: { propertyId: { $in: properties.map((p) => p._id) }, deleted: { $ne: true }, disabled: { $ne: true } } },
    { $group: { _id: "$propertyId", units: { $sum: 1 } } },
  ]);
  const unitsByProperty = new Map(unitCounts.map((u) => [String(u._id), u.units as number]));

  const lines: BillLine[] = properties.map((property) => {
    const type = typeFor.get(property.category);
    const specialPrice = property.subscriptionUnitPrice != null;
    const unitPrice = specialPrice ? Number(property.subscriptionUnitPrice) : type?.unitPrice ?? 0;
    const discount = specialPrice ? 0 : type?.discount ?? 0;
    const units = unitsByProperty.get(String(property._id)) ?? 0;

    const trialEnd = new Date(property.createdAt || billingDate);
    trialEnd.setDate(trialEnd.getDate() + (type?.trialDays ?? 0));
    const trial = trialEnd > billingDate;

    const amount = trial ? 0 : Math.round(unitPrice * units * (1 - discount / 100) * 100) / 100;
    return {
      propertyId: String(property._id),
      propertyName: property.name,
      propertyType: property.category,
      unitPrice,
      units,
      discount,
      specialPrice,
      trial,
      amount,
    };
  });
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return { lines, total };
}
