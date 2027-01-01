import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import { PropertyType } from "@/utils/contants";
import { extraFeatures, normalizeLimits, normalizeModules, type PlanLimits } from "@/lib/plan-modules";

/**
 * Server-only helpers for per-property-type subscription billing.
 *
 * Each property type has one or more plans. Every plan has its own price per unit, description,
 * features, trial length and discount. One plan per type is the default; a property that has not
 * picked a plan (no subscriptionPlanId, or one that no longer exists) is billed on the default.
 */

export const DEFAULT_PLAN_ID = "standard";

/** The plans of a property type the admin has not set up yet. New properties start on the first one. */
export const STARTER_PLANS = [
  { planId: "free", name: "Free", unitPrice: 0, isDefault: true },
  { planId: "standard", name: "Standard", unitPrice: 29 },
  { planId: "pro", name: "Pro", unitPrice: 49 },
];

export type TypePrice = PlanLimits & {
  propertyType: string;
  planId: string;
  name: string;
  isDefault: boolean;
  unitPrice: number;
  description: string;
  features: string[];
  modules: string[] | null; // keys from lib/plan-modules.ts; null until the admin sets them
  trialDays: number;
  discount: number; // percent off unitPrice
};
export type Pricing = { prices: TypePrice[]; currency: string };
export type BillLine = {
  propertyId: string;
  propertyName: string;
  propertyType: string;
  planId: string;
  planName: string;
  unitPrice: number;
  units: number;
  discount: number;
  specialPrice: boolean;
  trial: boolean;
  amount: number;
};

const clampPercent = (n: unknown) => Math.min(100, Math.max(0, Number(n) || 0));

/** Turns a plan name into an id that is unique among `taken`. */
export function makePlanId(name: string, taken: Set<string>) {
  const base =
    String(name || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "plan";
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/** Cleans one stored or submitted plan. planId is left as given (may be empty). */
export function normalizePlan(p: any, propertyType: string): TypePrice {
  const modules = normalizeModules(p?.modules);
  const features: string[] = (Array.isArray(p?.features) ? p.features : [])
    .map((f: unknown) => String(f || "").trim())
    .filter(Boolean);
  return {
    propertyType,
    planId: String(p?.planId || "").trim(),
    name: String(p?.name || "").trim().slice(0, 60),
    isDefault: !!p?.isDefault,
    unitPrice: Math.max(0, Number(p?.unitPrice) || 0),
    description: String(p?.description || "").trim().slice(0, 500),
    // Until a plan has modules, its feature lines are the only description of what it includes
    features: (modules ? extraFeatures(features) : features).slice(0, 20),
    modules,
    ...normalizeLimits(p),
    trialDays: Math.max(0, Math.round(Number(p?.trialDays) || 0)),
    discount: clampPercent(p?.discount),
  };
}

/**
 * Gives every plan of one type a unique id and a name, and makes exactly one plan the default.
 * The default comes first, so `prices.find((p) => p.propertyType === type)` returns it.
 */
export function finishTypePlans(plans: TypePrice[]): TypePrice[] {
  const taken = new Set<string>();
  const out = plans.map((p, i) => {
    const name = p.name || (i === 0 ? "Standard" : `Plan ${i + 1}`);
    let planId = p.planId && !taken.has(p.planId) ? p.planId : "";
    if (!planId) planId = i === 0 && !taken.has(DEFAULT_PLAN_ID) && !p.name ? DEFAULT_PLAN_ID : makePlanId(name, taken);
    taken.add(planId);
    return { ...p, planId, name };
  });
  const defaultIndex = Math.max(0, out.findIndex((p) => p.isDefault));
  out.forEach((p, i) => (p.isDefault = i === defaultIndex));
  return [out[defaultIndex], ...out.filter((_, i) => i !== defaultIndex)].filter(Boolean);
}

/** Returns every plan, with every PropertyType present (a type with no plans gets the starter plans). */
export async function getPricing(): Promise<Pricing> {
  const doc: any = await SubscriptionPricingModel.findOne({ key: "default" }).lean();
  const stored = new Map<string, any[]>();
  for (const p of doc?.prices || []) {
    if (!p?.propertyType) continue;
    stored.set(p.propertyType, [...(stored.get(p.propertyType) || []), p]);
  }
  return {
    prices: Object.values(PropertyType).flatMap((type) => {
      return finishTypePlans((stored.get(type) || STARTER_PLANS).map((p) => normalizePlan(p, type)));
    }),
    currency: doc?.currency || "₹",
  };
}

/** The plan a property is billed on: the one it picked, or its type's default. */
export function planForProperty(pricing: Pricing, propertyType: string, planId?: string | null) {
  const plans = pricing.prices.filter((p) => p.propertyType === propertyType);
  return plans.find((p) => planId && p.planId === planId) || plans.find((p) => p.isDefault) || plans[0];
}

/**
 * One line per active property: price per unit x number of units.
 * - The property's chosen plan (or its type's default plan) sets the price, discount and trial.
 * - An admin special price on the property replaces the plan price, and no discount applies to it.
 * - A property still inside its plan's trial (counted from when it was added) is billed 0.
 */
export async function computeBusinessBill(businessId: unknown, pricing: Pricing, billingDate = new Date()) {
  const properties: any[] = await PropertyModel.find({ businessId, deleted: { $ne: true }, disabled: { $ne: true } })
    .select("name category createdAt subscriptionUnitPrice subscriptionPlanId")
    .lean();
  const unitCounts: any[] = await UnitModel.aggregate([
    { $match: { propertyId: { $in: properties.map((p) => p._id) }, deleted: { $ne: true }, disabled: { $ne: true } } },
    { $group: { _id: "$propertyId", units: { $sum: 1 } } },
  ]);
  const unitsByProperty = new Map(unitCounts.map((u) => [String(u._id), u.units as number]));

  const lines: BillLine[] = properties.map((property) => {
    const plan = planForProperty(pricing, property.category, property.subscriptionPlanId);
    const specialPrice = property.subscriptionUnitPrice != null;
    const unitPrice = specialPrice ? Number(property.subscriptionUnitPrice) : plan?.unitPrice ?? 0;
    const discount = specialPrice ? 0 : plan?.discount ?? 0;
    const units = unitsByProperty.get(String(property._id)) ?? 0;

    const trialEnd = new Date(property.createdAt || billingDate);
    trialEnd.setDate(trialEnd.getDate() + (plan?.trialDays ?? 0));
    const trial = trialEnd > billingDate;

    const amount = trial ? 0 : Math.round(unitPrice * units * (1 - discount / 100) * 100) / 100;
    return {
      propertyId: String(property._id),
      propertyName: property.name,
      propertyType: property.category,
      planId: plan?.planId ?? DEFAULT_PLAN_ID,
      planName: plan?.name ?? "Standard",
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
