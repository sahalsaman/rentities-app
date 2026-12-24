

import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from 'react-hot-toast'
import { Analytics } from "@vercel/analytics/next"
import { app_config } from "@/app/app-config";
import Head from "next/head";
import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

// viewport-fit=cover lets env(safe-area-inset-*) report the iPhone home-indicator area.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
   title: {
    default: "Rentities | Property Management App",
    template: "%s | Rentities",
  },
  description: 'Discover top-tier rental property management services designed to maximize your rental income, simplify tenant management, streamline rent collection, and reduce operational hassles.',
  keywords: 'rental property management, rent business,property managent, rent invoice, real estate management, pg management, hostel management, dormitory management, apartment management, rent collection, flat management, tenant screening, maintenance services, landlord solutions, WEBCOS',
  authors: [{ name: 'WEBCOS', url: 'https://webcos.co' }],
  creator: 'WEBCOS',
  publisher: 'WEBCOS',
  applicationName: 'Rentities - Property Management App',
  category: 'Real Estate',
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  alternates: {
    canonical: "https://app.rentities.in",
    languages: {
      "en-IN": "https://app.rentities.in/en-IN",
    },
  },
  openGraph: {
    title: 'Rental Property Management - Maximize Rental Income',
    description: 'Professional rental property management application. From tenant screening to rent collection, we handle it all for landlords and property owners.',
    url: 'https://app.rentities.in',
     siteName: "Rentities",
    images: [
      {
        url: '../../public/logo.png',
        width: 1200,
        height: 630,
        alt: "Rentities - Rent Collection App",
      },
    ],
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
       card: "summary_large_image",
    title: "Rentities | Rent Collection & Property Management App",
    description:
      "Simplify rent collection and tenant management with Rentities. For landlords, PGs, and hostel owners.",
    images: ["/logo.png"],
    creator: "@webcos",
  },
   icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <Head>
        <title>{app_config.APP_NAME} – Smart Rental Management</title>
        <meta name="description" content="Automate rent collection, track maintenance, and manage properties effortlessly." />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "Rentities",
              operatingSystem: "Web, Android, iOS",
              applicationCategory: "FinanceApplication",
              description:
                "Rentities is a smart rent collection and property management app that automates rent payments, reminders, invoices, and tenant tracking for landlords.",
              url: "https://rentities.in",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "INR",
              },
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: "4.9",
                ratingCount: "127",
              },
              publisher: {
                "@type": "Organization",
                name: "WEBCOS",
                url: "https://webcos.co",
                logo: "https://rentities.in/app logo.png",
              },
            }),
          }}
        />
      
      </Head>
      <body>{children}
        <Analytics />
        <Toaster />
      </body>
    </html>
  );
}

