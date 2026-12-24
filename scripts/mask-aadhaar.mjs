/**
 * Cuts full Aadhaar numbers already saved on users down to the last 4 digits.
 *   node scripts/mask-aadhaar.mjs           counts them and changes nothing
 *   node scripts/mask-aadhaar.mjs --apply   changes them; this can't be undone
 */
import mongoose from "mongoose";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured.");
const apply = process.argv.includes("--apply");

await mongoose.connect(process.env.MONGODB_URI);
const users = mongoose.connection.collection("users");
let found = 0;
for await (const user of users.find({ verificationIdCardNumber: { $type: "string", $ne: "" } }, { projection: { verificationIdCardNumber: 1 } })) {
  const digits = user.verificationIdCardNumber.replace(/\D/g, "");
  if (digits.length !== 12 || !/^[\d\s-]+$/.test(user.verificationIdCardNumber.trim())) continue;
  found += 1;
  if (apply) await users.updateOne({ _id: user._id }, { $set: { verificationIdCardNumber: `XXXX XXXX ${digits.slice(-4)}` } });
}
console.log(apply ? `Masked ${found} Aadhaar numbers.` : `Found ${found} full Aadhaar numbers. Run again with --apply to mask them.`);
await mongoose.disconnect();
