import UserModel from "@/models/User";
import { isValidPayToken } from "@/utils/tenantPaymentLink";
import { UserRoles } from "@/utils/contants";

/** Finds the active tenant behind a public pay token, or null. Never throws on bad input. */
export async function findTenantByPayToken(token: unknown) {
  if (!isValidPayToken(token)) return null;
  return UserModel.findOne(
    { payToken: token, role: UserRoles.USER, deleted: false, disabled: false },
    { _id: 1, firstName: 1, lastName: 1, countryCode: 1, phone: 1 }
  ).lean() as Promise<any>;
}

export const noStore = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
