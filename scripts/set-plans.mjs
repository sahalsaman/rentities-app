/**
 * Gives every property type three subscription plans: Free, Standard (₹29) and Pro (₹49) per unit a month.
 *   node --env-file=.env.dev scripts/set-plans.mjs           shows the changes and saves nothing
 *   node --env-file=.env.dev scripts/set-plans.mjs --apply   saves a backup file in ~/rentities-backups, then the plans
 *
 * A plan that is already there keeps its id, default, free days, discount, description, modules and limits, so every
 * property stays on the plan it has. Nothing is saved if a plan would have to be removed.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import mongoose from "mongoose";

// Same values as PropertyType in utils/contants.ts
const TYPES = [
  "Cmmercial Building", "Hotel", "Lodge/Unit", "PG/Hostel", "House", "Flat/Apartment", "Turf", "Conference Hall", "Auditorium",
  "Godown", "Office Unit", "Co-Working Unit", "Land Unit", "Rest Unit", "Resort", "Dormitory",
];
const PLANS = [
  { name: "Free", unitPrice: 0, id: "free" },
  { name: "Standard", unitPrice: 29, id: "standard" },
  { name: "Pro", unitPrice: 49, id: "pro" },
];

const apply = process.argv.includes("--apply");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured. Pass the env file with --env-file.");
await mongoose.connect(process.env.MONGODB_URI, process.env.DB_NAME ? { dbName: process.env.DB_NAME } : undefined);

try {
  const collection = mongoose.connection.collection("subscriptionpricings");
  console.log(`Database: ${mongoose.connection.name}`);
  const doc = await collection.findOne({ key: "default" });
  const current = doc?.prices || [];
  const other = current.filter((p) => !TYPES.includes(p.propertyType));
  if (other.length) throw new Error(`Unknown property types: ${[...new Set(other.map((p) => p.propertyType))].join(", ")}`);

  const prices = TYPES.flatMap((propertyType) => {
    const left = current.filter((p) => p.propertyType === propertyType);
    const take = (test) => {
      const index = left.findIndex(test);
      return index < 0 ? null : left.splice(index, 1)[0];
    };
    const isPaid = (p) => p.unitPrice > 0;
    const matched = [
      take((p) => !isPaid(p)),
      null,
      take((p) => isPaid(p) && /^pro$/i.test(String(p.name).trim())),
    ];
    matched[1] = take((p) => isPaid(p) && /^standard$/i.test(String(p.name).trim()));
    if (left.length) throw new Error(`${propertyType} has a plan that fits none of the three: ${left.map((p) => `${p.name} ₹${p.unitPrice}`).join(", ")}`);

    // An id has to be unique within the type, and properties refer to it
    const taken = new Set(matched.filter(Boolean).map((p) => p.planId));
    const freeId = (id) => {
      let next = id;
      for (let i = 2; taken.has(next); i++) next = `${id}-${i}`;
      taken.add(next);
      return next;
    };
    const hasDefault = matched.some((p) => p?.isDefault);
    return PLANS.map(({ name, unitPrice, id }, i) => {
      const old = matched[i];
      if (old && !old.planId) throw new Error(`${propertyType} ${old.name} has no plan id. Save it once in Admin > Pricing first.`);
      return {
        ...(old || { propertyType, planId: freeId(id), description: "", features: [], trialDays: 0, discount: 0 }),
        name,
        unitPrice,
        isDefault: hasDefault ? !!old?.isDefault : i === 0,
      };
    });
  });

  for (const type of TYPES) {
    const show = (list) => list.filter((p) => p.propertyType === type).map((p) => `${p.name} ₹${p.unitPrice}${p.isDefault ? " (default)" : ""}`).join(", ") || "none";
    console.log(`${type}: ${show(current)}  ->  ${show(prices)}`);
  }

  if (!apply) console.log(`\n${prices.length} plans. Nothing was saved. Run again with --apply to save them.`);
  else {
    const folder = join(homedir(), "rentities-backups");
    await mkdir(folder, { recursive: true });
    const file = join(folder, `plans-${mongoose.connection.name}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    await writeFile(file, JSON.stringify(doc, null, 2), { flag: "wx" });
    console.log(`\nBackup: ${file}`);

    const now = new Date();
    if (doc) {
      // Matching the old plans means a change made in the admin meanwhile is never overwritten
      const result = await collection.updateOne({ _id: doc._id, prices: doc.prices }, { $set: { prices, updatedAt: now } });
      if (!result.matchedCount) throw new Error("The plans changed while this ran. Nothing was saved. Run it again.");
    } else await collection.insertOne({ key: "default", currency: "₹", prices, createdAt: now, updatedAt: now });
    const saved = await collection.findOne({ key: "default" });
    console.log(`Saved ${saved.prices.length} plans.`);
  }
} finally {
  await mongoose.disconnect();
}
