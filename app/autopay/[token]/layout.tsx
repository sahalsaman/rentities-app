import type { Metadata } from "next";

// The link works without a login, so it must stay out of search engines and referrer headers.
export const metadata: Metadata = { title: "UPI Autopay", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AutopayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
