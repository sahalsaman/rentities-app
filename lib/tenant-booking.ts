import BookingModel from "@/models/Booking";
import { getTokenValue } from "@/utils/tokenHandler";
import { UserRoles } from "@/utils/contants";

/**
 * The logged-in tenant and their latest live booking (same rule as /api/user/portal).
 * Returns null when the caller is not a tenant. `booking` is null when they have no booking yet.
 */
export async function getTenantContext(request: Request) {
  const token: any = getTokenValue(request);
  if (!token?.id || token.role !== UserRoles.USER) return null;
  const booking: any = await BookingModel.findOne({ userId: token.id, disabled: false, deleted: false })
    .sort({ createdAt: -1 })
    .lean();
  return { token, booking };
}
