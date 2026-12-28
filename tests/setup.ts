import { afterEach, beforeEach, vi } from "vitest";

// environment.ts reads process.env when it is first imported, so these must be set before any app code loads.
// They are fake values: no test ever talks to MongoDB, Meta, Resend, Razorpay or Cloudinary.
process.env.JWT_SECRET = "test-jwt-secret";
process.env.WHATSAPP_PHONE_NUMBER_ID = "test-phone-number-id";
process.env.WHATSAPP_ACCESS_TOKEN = "test-whatsapp-token";
process.env.WHATSAPP_API_VERSION = "v25.0";
process.env.RESEND_API_KEY = "re_test_key";
process.env.RESEND_FROM_EMAIL = "Rentities <invoices@example.test>";
process.env.APP_URL = "https://app.example.test";
process.env.SITE_URL = "https://site.example.test";
process.env.RAZORPAY_KEY_ID = "rzp_test_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_webhook_secret";
process.env.WHATSAPP_API_WEBHOOK_TOKEN = "wa-verify-token";
process.env.WHATSAPP_APP_SECRET = "wa-app-secret";
process.env.CRON_SECRET = "cron-secret";

// Never open a real database connection.
vi.mock("@/lib/db", () => ({ default: vi.fn(async () => ({})) }));

// No saved prices: every plan is unset, so nothing is limited. Tests about plans mock this model themselves.
vi.mock("@/models/SubscriptionPricing", () => ({ default: { findOne: () => ({ lean: async () => null }) } }));

// Any real HTTP call made through fetch fails the test. Tests that expect a call replace this with their own mock.
const blockedFetch = () => {
  throw new Error("Real network call attempted in a test. Mock fetch for this test.");
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(blockedFetch));
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
