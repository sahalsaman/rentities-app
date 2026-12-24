import UserModel from "@/models/User";
import type { Actor } from "./types";

const actorOf = (user: any, channel: Actor["channel"]): Actor => ({
  id: String(user._id),
  role: user.role,
  businessId: user.businessId ? String(user.businessId) : undefined,
  name: user.firstName || "there",
  channel,
});

const FIELDS = "firstName role businessId phone countryCode disabled deleted";

/**
 * Finds the person behind a WhatsApp number such as "919876543210". Meta has verified that the sender
 * owns the number, the same proof the login OTP relies on. Country code and phone are stored
 * separately, so the whole number is compared: the last 10 digits alone could match another country.
 */
export async function findWhatsAppActor(from: string): Promise<Actor | null> {
  const digits = String(from).replace(/\D/g, "");
  if (digits.length < 8) return null;
  const endings = [6, 7, 8, 9, 10, 11, 12].filter((n) => n < digits.length).map((n) => digits.slice(-n));
  const users: any[] = await UserModel.find({ phone: { $in: endings }, deleted: false, disabled: false }).select(FIELDS).lean();
  const user = users.find((u) => `${u.countryCode || "+91"}${u.phone}`.replace(/\D/g, "") === digits);
  return user ? actorOf(user, "whatsapp") : null;
}

/** The signed-in person, reloaded so a disabled account or changed role takes effect at once. */
export async function findAppActor(userId: string): Promise<Actor | null> {
  const user: any = await UserModel.findOne({ _id: userId, deleted: false, disabled: false }).select(FIELDS).lean();
  return user ? actorOf(user, "app") : null;
}
