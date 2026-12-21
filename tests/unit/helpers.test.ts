import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDate, formatMoney, initials } from "@/lib/format";
import { statusLabel, statusTone } from "@/lib/status";
import { calculateDueDate, calculateNextBillingdate } from "@/utils/functions";
import { allowRateLimit, clientIp } from "@/lib/security";
import { RentFrequency, statusColorMap } from "@/utils/contants";
import { makeRequest } from "../helpers/mocks";

describe("lib/format", () => {
  it("formats money in Indian grouping", () => {
    expect(formatMoney(10000)).toBe("₹10,000");
    expect(formatMoney(1234567)).toBe("₹12,34,567");
    expect(formatMoney("2500", "$")).toBe("$2,500");
    expect(formatMoney(null)).toBe("₹0");
    expect(formatMoney("abc")).toBe("₹0");
  });

  it("formats dates and handles empty or invalid input", () => {
    expect(formatDate("2027-11-17")).toBe("17 Nov 2027");
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
  });

  it("builds initials", () => {
    expect(initials("Shayan K")).toBe("SK");
    expect(initials("a b c")).toBe("AB");
    expect(initials("")).toBe("?");
  });
});

describe("lib/status", () => {
  it("maps statuses to tones case-insensitively", () => {
    expect(statusTone("Paid")).toBe("success");
    expect(statusTone("PENDING")).toBe("warning");
    expect(statusTone(" overdue ")).toBe("danger");
    expect(statusTone("Booked")).toBe("primary");
    expect(statusTone("something new")).toBe("neutral");
    expect(statusTone(undefined)).toBe("neutral");
  });

  it("labels statuses", () => {
    expect(statusLabel("checked-in")).toBe("Checked-in");
    expect(statusLabel(null)).toBe("Unknown");
  });

  it("keeps the deprecated colour map in step with the tones", () => {
    expect(statusColorMap["Paid"]).toContain("success");
    expect(statusColorMap["Overdue"]).toContain("danger");
  });
});

describe("utils/functions", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    [RentFrequency.DAY, 1],
    [RentFrequency.WEEK, 1],
    [RentFrequency.MONTH, 5],
    [RentFrequency.YEAR, 10],
    ["Unknown" as RentFrequency, 5],
  ])("gives a %s invoice a due date %i day(s) out", (frequency, days) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-10T10:00:00Z"));
    const due = calculateDueDate(frequency);
    expect(due.getTime() - Date.now()).toBe(days * 24 * 60 * 60 * 1000);
  });

  it("works out the next billing date from check-in", () => {
    const checkIn = new Date("2027-01-31T00:00:00Z");
    expect(calculateNextBillingdate(checkIn, RentFrequency.DAY).toISOString()).toBe("2027-02-01T00:00:00.000Z");
    expect(calculateNextBillingdate(checkIn, RentFrequency.WEEK).toISOString()).toBe("2027-02-07T00:00:00.000Z");
    expect(calculateNextBillingdate(new Date("2027-01-15T00:00:00Z"), RentFrequency.MONTH).toISOString()).toBe(
      "2027-02-15T00:00:00.000Z"
    );
    expect(calculateNextBillingdate(checkIn, RentFrequency.YEAR).toISOString()).toBe("2028-01-31T00:00:00.000Z");
  });

  it("does not change the check-in date it was given", () => {
    const checkIn = new Date("2027-01-15T00:00:00Z");
    calculateNextBillingdate(checkIn, RentFrequency.MONTH);
    expect(checkIn.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });
});

describe("lib/security", () => {
  it("allows requests up to the limit, then blocks until the window resets", () => {
    vi.useFakeTimers();
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(allowRateLimit(key, 3, 1000)).toBe(true);
    expect(allowRateLimit(key, 3, 1000)).toBe(false);
    vi.advanceTimersByTime(1001);
    expect(allowRateLimit(key, 3, 1000)).toBe(true);
    vi.useRealTimers();
  });

  it("reads the first forwarded IP", () => {
    expect(clientIp(makeRequest("/", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } }))).toBe("1.2.3.4");
    expect(clientIp(makeRequest("/"))).toBe("unknown");
  });
});
