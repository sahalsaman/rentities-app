import crypto from "crypto";
import AgreementModel from "@/models/Agreement";
import Notification from "@/models/Notification";
import UserModel from "@/models/User";
import { RentFrequency } from "@/utils/contants";
import { formatDate, formatMoney } from "@/lib/format";

export const DEFAULT_NOTICE_DAYS = 30;

type Parties = { booking: any; property: any; unit: any; business: any; tenant: any };
type Terms = { noticeDays?: unknown; otherTerms?: unknown };

const fullName = (u: any) => [u?.firstName, u?.lastName].filter(Boolean).join(" ").trim();
// Booking dates are saved as midnight UTC, so they are read back in UTC to keep the same day.
const day = (value: any) => formatDate(value, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function cleanTerms({ noticeDays, otherTerms }: Terms) {
  const days = noticeDays === "" || noticeDays == null ? NaN : Number(noticeDays);
  return {
    noticeDays: Number.isInteger(days) && days >= 0 && days <= 365 ? days : DEFAULT_NOTICE_DAYS,
    otherTerms: typeof otherTerms === "string" ? otherTerms.trim().slice(0, 3000) : "",
  };
}

export function buildAgreement({ booking, property, unit, business, tenant, owner }: Parties & { owner: any }, terms: Terms) {
  const { noticeDays, otherTerms } = cleanTerms(terms);
  const location = property?.location?.address ? property.location : property || {};
  const address = [location.address, location.city, location.state, location.zipCode].filter(Boolean).join(", ");
  const ownerName = fullName(owner) || business?.name || "the owner";
  const ownerLabel = business?.name && business.name !== ownerName ? `${ownerName} (${business.name})` : ownerName;
  const currency = property?.currency || "₹";
  const frequency = booking.frequency as RentFrequency | undefined;
  const longStay = frequency === RentFrequency.MONTH || frequency === RentFrequency.YEAR;
  const per = frequency ? ` for each ${frequency.toLowerCase()}` : "";

  const clauses = [
    {
      heading: "Who and where",
      text: `This agreement is between ${ownerLabel}, the owner, and ${fullName(tenant) || "the tenant"}, the tenant. It is for ${unit?.name || "the unit"} at ${property?.name || "the property"}${address ? `, ${address}` : ""}.`,
    },
    {
      heading: "Stay",
      text: `The stay starts on ${booking.checkIn ? day(booking.checkIn) : "the check-in date agreed with the owner"}${booking.checkOut ? ` and ends on ${day(booking.checkOut)}` : ""}.`,
    },
    {
      heading: "Rent",
      text: `The rent is ${formatMoney(booking.amount, currency)}${per}. The tenant pays each invoice by its due date.`,
    },
    ...(booking.advanceAmount > 0
      ? [{
          heading: "Advance",
          text: `The tenant pays an advance of ${formatMoney(booking.advanceAmount, currency)}. The owner returns it when the tenant leaves, after taking out any unpaid rent and the cost of any damage beyond normal wear.`,
        }]
      : []),
    ...(longStay && noticeDays > 0
      ? [{
          heading: "Leaving",
          text: `The tenant or the owner can end the stay by telling the other at least ${noticeDays} ${noticeDays === 1 ? "day" : "days"} before.`,
        }]
      : []),
    {
      heading: "Using the place",
      text: "The tenant keeps the place in good condition, follows the property's rules and the law, and does not rent it to anyone else without the owner's written permission.",
    },
    ...(otherTerms ? [{ heading: "Other terms", text: otherTerms }] : []),
    {
      heading: "Accepting",
      text: "The owner offers these terms through Rentities. The tenant agrees to them by pressing Accept after signing in with their own WhatsApp number. Rentities keeps a record of this and is not a party to the agreement.",
    },
  ];
  const title = `Rental agreement for ${unit?.name || "unit"}, ${property?.name || "property"}`;
  const textHash = crypto.createHash("sha256").update(JSON.stringify([title, clauses])).digest("hex");
  return { title, clauses, noticeDays, otherTerms, textHash };
}

export function latestAgreement(bookingId: unknown): Promise<any> {
  return AgreementModel.findOne({ bookingId }).sort({ version: -1 }).lean() as Promise<any>;
}

/** Issues the agreement for a booking and asks the tenant to accept it. Unchanged text is not issued twice. */
export async function issueAgreement(parties: Parties, terms: Terms) {
  const { booking, business, tenant } = parties;
  const owner = business?.owner ? await UserModel.findById(business.owner) : null;
  const draft = buildAgreement({ ...parties, owner }, terms);
  const last = await latestAgreement(booking._id);
  if (last?.textHash === draft.textHash) return last;

  // Create the new version first: if that fails, the previous one still stands.
  const agreement = await AgreementModel.create({
    ...draft,
    businessId: booking.businessId,
    bookingId: booking._id,
    userId: tenant._id,
    version: (last?.version || 0) + 1,
  });
  await AgreementModel.updateMany(
    { bookingId: booking._id, version: { $lt: agreement.version }, status: { $ne: "replaced" } },
    { $set: { status: "replaced" } }
  );
  await Notification.create({
    businessId: booking.businessId,
    userId: tenant._id,
    title: last ? "Your rental agreement has changed" : "Your rental agreement is ready",
    message: "Please read it and press Accept.",
    href: "/user/agreement",
  });
  return agreement;
}

/** The terms a tenant agreed to. The check-out date is left out: setting it is how a stay is ended. */
export const termsChanged = (before: any, after: any) =>
  Number(before.amount || 0) !== Number(after.amount || 0) ||
  Number(before.advanceAmount || 0) !== Number(after.advanceAmount || 0) ||
  new Date(before.checkIn || 0).getTime() !== new Date(after.checkIn || 0).getTime();

/** What the owner and tenant screens need. Leaves out the IP address and device. */
export function agreementView(a: any) {
  if (!a) return null;
  const { _id, version, status, title, clauses, noticeDays, otherTerms, acceptedAt, acceptedName, createdAt } = a;
  return { _id, version, status, title, clauses, noticeDays, otherTerms, acceptedAt, acceptedName, createdAt };
}
