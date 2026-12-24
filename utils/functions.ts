import { RentFrequency } from "./contants";

export function calculateDueDate(frequency: RentFrequency): Date {
  const dueDate = new Date();

  switch (frequency) {
    case RentFrequency.DAY:
      dueDate.setDate(dueDate.getDate() + 1);
      break;
    case RentFrequency.WEEK:
      dueDate.setDate(dueDate.getDate() + 1);
      break;
    case RentFrequency.MONTH:
      dueDate.setDate(dueDate.getDate() + 5);
      break;
    case RentFrequency.YEAR:
      dueDate.setDate(dueDate.getDate() + 10);
      break;
    default:
      // fallback — 5 days (if frequency missing)
      dueDate.setDate(dueDate.getDate() + 5);
  }
  return dueDate;
}


export function calculateNextBillingdate(checkInDate: Date, frequency: RentFrequency): Date {
  let calculatedDate = new Date(checkInDate);

  switch (frequency) {
    case RentFrequency.DAY:
      calculatedDate.setDate(calculatedDate.getDate() + 1);
      break;

    case RentFrequency.WEEK:
      calculatedDate.setDate(calculatedDate.getDate() + 7);
      break;

    case RentFrequency.MONTH:
      calculatedDate.setMonth(calculatedDate.getMonth() + 1);
      break;

    case RentFrequency.YEAR:
      calculatedDate.setFullYear(calculatedDate.getFullYear() + 1);
      break;
  }

  return calculatedDate
}

/**
 * The first billing date after `after`, counting whole periods from the check-in date.
 * Counting from check-in keeps the billing day fixed (a tenant who joined on the 31st is billed on
 * the 28th in February and on the 31st again in March), and a back-dated check-in lands on the next
 * upcoming date instead of one already in the past, which the daily job would never pick up.
 */
export function nextBillingDateAfter(checkIn: Date | string, frequency: RentFrequency, after: Date = new Date()): Date {
  const start = new Date(checkIn);
  const at = (periods: number) => {
    const d = new Date(start);
    if (frequency === RentFrequency.DAY) d.setDate(d.getDate() + periods);
    else if (frequency === RentFrequency.WEEK) d.setDate(d.getDate() + periods * 7);
    else {
      const months = frequency === RentFrequency.YEAR ? periods * 12 : periods;
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + months);
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, lastDay));
    }
    return d;
  };
  let periods = 1;
  while (at(periods) <= after) periods += 1;
  return at(periods);
}
