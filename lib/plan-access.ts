import { NextResponse } from "next/server";
import BookingModel from "@/models/Booking";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import { getPricing, planForProperty, type Pricing, type TypePrice } from "@/lib/subscription-billing";
import { PLAN_LIMITS, moduleLabel, type PlanLimitKey } from "@/lib/plan-modules";
import { BookingStatus } from "@/utils/contants";

/**
 * Server-only: keeps owners inside their subscription plan (lib/plan-modules.ts lists the modules and limits).
 *
 * - The plan belongs to a property. Something business-wide, such as managers, is allowed when any property's plan has it.
 * - A plan whose modules the admin has not set allows everything.
 * - Only new use is stopped. Nothing already saved is removed or switched off when a plan changes.
 */

const PLAN_FIELDS = "name category subscriptionPlanId";
const unset = (pricing: Pricing) => pricing.prices.every((p) => !p.modules);

const planOf = (pricing: Pricing, property: any) => planForProperty(pricing, property?.category, property?.subscriptionPlanId);
const includes = (plan: TypePrice | undefined, key: string) => !plan?.modules || plan.modules.includes(key);

/** For callers that already have the prices and the property (with its category and subscriptionPlanId). */
export function planAllows(pricing: Pricing, property: any, key: string): boolean {
  return includes(planOf(pricing, property), key);
}

/** Whether the property's plan includes a module. */
export async function propertyHasModule(propertyId: unknown, key: string): Promise<boolean> {
  const pricing = await getPricing();
  if (unset(pricing)) return true;
  const property: any = await PropertyModel.findById(propertyId).select(PLAN_FIELDS).lean();
  return !property || planAllows(pricing, property, key);
}

const liveProperties = (businessId: unknown): Promise<any[]> =>
  PropertyModel.find({ businessId, deleted: { $ne: true } }).select(PLAN_FIELDS).lean() as unknown as Promise<any[]>;

/** Whether any of the business's properties has a plan with the module. */
export async function businessHasModule(businessId: unknown, key: string): Promise<boolean> {
  const pricing = await getPricing();
  if (unset(pricing)) return true;
  const properties = await liveProperties(businessId);
  return !properties.length || properties.some((p) => planAllows(pricing, p, key));
}

const refuse = (message: string) => NextResponse.json({ message, code: "PLAN" }, { status: 403 });

/** A 403 answer when the plan leaves the module out, or null to carry on. Without one of its properties the whole business is checked. */
export async function moduleBlocked(businessId: unknown, propertyId: unknown, key: string) {
  const pricing = await getPricing();
  if (unset(pricing)) return null;
  const properties = await liveProperties(businessId);
  // The id can come from the request, so only the business's own properties count
  const property = propertyId && properties.find((p) => String(p._id) === String(propertyId));
  const checked = property ? [property] : properties;
  const allowed = !checked.length || checked.some((p) => planAllows(pricing, p, key));
  return allowed ? null : refuse(`${moduleLabel(key)} isn't part of your subscription plan. Change the plan to use it.`);
}

function overLimit(plan: TypePrice | undefined, key: PlanLimitKey, used: number, adding: number): string | null {
  const max = plan?.[key];
  if (!max || used + adding <= max) return null;
  const { one, noun, scope } = PLAN_LIMITS.find((l) => l.key === key)!;
  const left = Math.max(0, max - used);
  return `The ${plan!.name} plan allows up to ${max} ${max === 1 ? one : noun} ${scope}, and you have ${used}.${
    left ? ` You can add ${left} more.` : ""
  } Change the plan to add more.`;
}

/**
 * Why the business can't have one more property on this plan, or null if it can.
 * planId is empty for a new property, which starts on its type's default plan.
 */
export async function propertyLimitMessage(businessId: unknown, category: string, planId?: string | null, exceptPropertyId?: unknown) {
  const pricing = await getPricing();
  const plan = planForProperty(pricing, category, planId);
  if (!plan?.maxProperties) return null;
  const same = (await liveProperties(businessId)).filter(
    (p) => p.category === category && String(p._id) !== String(exceptPropertyId || "") && planOf(pricing, p)?.planId === plan.planId
  );
  return overLimit(plan, "maxProperties", same.length, 1);
}

/** Why the property can't have `adding` more units, or null if it can. Counts the units it is billed for. */
export async function unitLimitMessage(propertyId: unknown, adding = 1) {
  const plan = await planOfId(propertyId, "maxUnits");
  if (!plan) return null;
  const used = await UnitModel.countDocuments({ propertyId, deleted: { $ne: true }, disabled: { $ne: true } });
  return overLimit(plan, "maxUnits", used, adding);
}

/** Why the property can't have one more current tenant, or null if it can. Tenants who checked out don't count. */
export async function tenantLimitMessage(propertyId: unknown) {
  const plan = await planOfId(propertyId, "maxTenants");
  if (!plan) return null;
  const used = await BookingModel.countDocuments({
    propertyId,
    status: { $ne: BookingStatus.CHECKED_OUT },
    deleted: { $ne: true },
    disabled: { $ne: true },
  });
  return overLimit(plan, "maxTenants", used, 1);
}

async function planOfId(propertyId: unknown, limit: PlanLimitKey) {
  const pricing = await getPricing();
  if (pricing.prices.every((p) => !p[limit])) return null;
  const property: any = await PropertyModel.findById(propertyId).select(PLAN_FIELDS).lean();
  return property ? planOf(pricing, property) : null;
}

/** What the owner's screens need to lock pages. null means everything is included. */
export async function planAccess(businessId: unknown, propertyId?: string | null) {
  const pricing = await getPricing();
  const properties = unset(pricing) ? [] : await liveProperties(businessId);
  const property = properties.find((p) => String(p._id) === String(propertyId || ""));
  const plans = properties.map((p) => planOf(pricing, p));
  return {
    planName: property ? planOf(pricing, property)?.name ?? null : null,
    modules: property ? planOf(pricing, property)?.modules ?? null : null,
    businessModules: plans.length && plans.every((p) => p?.modules) ? [...new Set(plans.flatMap((p) => p!.modules!))] : null,
  };
}

/** Database conditions matching properties whose plan leaves the module out, for use with $nor. */
export async function propertiesWithout(key: string): Promise<Record<string, unknown>[]> {
  const { prices } = await getPricing();
  return prices
    .filter((p) => !includes(p, key))
    .map((p) => ({
      category: p.propertyType,
      // A property with no plan, or one that no longer exists, is on the default plan
      subscriptionPlanId: p.isDefault
        ? { $nin: prices.filter((o) => o.propertyType === p.propertyType && !o.isDefault).map((o) => o.planId) }
        : p.planId,
    }));
}
