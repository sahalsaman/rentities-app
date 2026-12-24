import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, parseOwnerIntent, parsePhone, parseTenantDraft, parseTenantIntent } from "@/lib/assistant/parse";

const now = new Date("2026-12-23T07:00:00Z");

describe("parseOwnerIntent", () => {
  it.each([
    ["hi", "menu"],
    ["Who hasn't paid?", "unpaid"],
    ["who hasn’t paid yet", "unpaid"],
    ["who has not paid rent", "unpaid"],
    ["pending rent", "unpaid"],
    ["ആരാണ് പണം തന്നിട്ടില്ല", "unpaid"],
    ["vacant rooms", "vacant"],
    ["ഒഴിവ് ഉണ്ടോ", "vacant"],
    ["how much collected this month", "collected"],
    ["open complaints", "complaints"],
    ["who is leaving", "leaving"],
    ["cancel", "cancel"],
    ["Asha", "lookup"],
  ])("%s -> %s", (text, name) => expect(parseOwnerIntent(text).name).toBe(name));

  it("reads who paid, how much and how", () => {
    expect(parseOwnerIntent("Asha paid")).toMatchObject({ name: "paid", who: "asha", method: "Manual" });
    expect(parseOwnerIntent("mark Asha Menon paid 7,500 by gpay")).toMatchObject({ who: "asha menon", amount: 7500, method: "UPI" });
    expect(parseOwnerIntent("received 6500 from Ravi")).toMatchObject({ name: "paid", who: "ravi", amount: 6500 });
  });

  it("never turns a question into a payment", () => {
    for (const text of ["who paid", "has everyone paid", "unpaid", "who all paid this month"]) expect(parseOwnerIntent(text).name).not.toBe("paid");
  });

  it("reads reminders and expenses", () => {
    expect(parseOwnerIntent("remind all")).toEqual({ name: "remind", who: "" });
    expect(parseOwnerIntent("send reminder to Asha")).toEqual({ name: "remind", who: "asha" });
    expect(parseOwnerIntent("expense ₹1,500 for water tank")).toEqual({ name: "expense", amount: 1500, title: "water tank" });
  });
});

describe("parseTenantDraft", () => {
  it("reads a whole tenant from one message", () => {
    expect(parseTenantDraft("Asha Menon +91 98765 43210 room 101 rent 6,000 advance 10000 from 1 Jan", now)).toEqual({
      firstName: "Asha", lastName: "Menon", phone: "9876543210", unitName: "101", amount: 6000, advanceAmount: 10000, checkIn: "2027-01-01",
    });
  });

  it("leaves out what is missing and keeps a zero advance", () => {
    expect(parseTenantDraft("Ravi 9876543211 advance 0 today", now)).toEqual({ firstName: "Ravi", lastName: "", phone: "9876543211", advanceAmount: 0, checkIn: "2026-12-23" });
    expect(parseTenantDraft("", now)).toEqual({});
  });
});

it("reads amounts, phones and dates, and rejects nonsense", () => {
  expect([parseAmount("₹6,500"), parseAmount("6.5k"), parseAmount("6500/-"), parseAmount("abc"), parseAmount("0")]).toEqual([6500, 6500, 6500, undefined, undefined]);
  expect([parsePhone("+91 98765-43210"), parsePhone("09876543210"), parsePhone("12345"), parsePhone("1234567890")]).toEqual(["9876543210", "9876543210", undefined, undefined]);
  expect([parseDate("1 Jan", now), parseDate("20/12", now), parseDate("05/01/27", now), parseDate("31 Feb 2027", now), parseDate("soon", now)])
    .toEqual(["2027-01-01", "2026-12-20", "2027-01-05", undefined, undefined]);
  // 8 PM UTC is already tomorrow in India.
  expect(parseDate("today", new Date("2026-12-23T20:00:00Z"))).toBe("2026-12-24");
});

it("reads tenant messages", () => {
  expect(parseTenantIntent("my rent?").name).toBe("due");
  expect(parseTenantIntent("Complaint: tap leaking")).toEqual({ name: "complaint", text: "tap leaking" });
  expect(parseTenantIntent("hello").name).toBe("menu");
});
