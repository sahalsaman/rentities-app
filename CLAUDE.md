# Rentities App — Claude Code Handoff

## What this repository is

This is the authenticated Rentities product application. Deploy it to **`app.rentities.in`**.

The separate marketing/public website is in the sibling repository:

```text
../rentities web
```

Use this app for authentication, business/owner/manager operations, tenant/user operations, and all application APIs.

## Commands

```bash
npm install
npm run dev -- --port 3002
npm run build
npm run start
```

The production build currently passes. There is a non-blocking Next warning about two `package-lock.json` files being found above the project directory.

## Stack

- Next.js 16, App Router, React 19, TypeScript/JavaScript
- Tailwind CSS + local UI primitives in `src/components/ui/`
- MongoDB/Mongoose
- JWT cookie authentication (`ARP_Token`)
- Meta WhatsApp Cloud API for OTP and invoice reminder templates
- Razorpay for payments
- Cloudinary for property images

## Important directories

```text
src/app/
  auth/                         # Phone/OTP login screens
  admin/                        # SaaS admin console
  business/                     # Owner + manager workspace
  user/                         # Tenant portal
  api/                          # App Route API handlers

src/components/
  PropertyFormModal.tsx         # Add/edit property + image upload + Maps link
  PropertyCard.tsx              # Business property card
  BookingFormModal.tsx
  InvoiceFormModal.tsx
  UnitFormModal.tsx
  auth/AuthFrame.tsx
  ui/                           # Reusable buttons, dialog, inputs, etc.

models/                         # Mongoose models
lib/db.ts                       # Cached Mongo connection (TypeScript)
environment.ts                  # Central env-variable accessor
src/proxy.ts                    # Route protection and role redirects
src/lib/api.ts                  # Browser API helpers
src/utils/tokenHandler.ts       # ARP_Token sign/verify helpers
src/utils/sendToWhatsApp.ts     # Meta Cloud API integration
```

## Route map

### Authentication

```text
/auth/login                     # Shared owner/manager/user WhatsApp OTP login
/auth/signup
/auth/verify-otp
```

Role redirects after authentication:

```text
admin             -> /admin/dashboard
owner / manager   -> /business/dashboard
user              -> /user/dashboard
```

This behavior is enforced in `src/proxy.ts`.

### Business module

```text
/business/dashboard
/business/analytics
/business/finance
/business/properties
/business/units
/business/bookings
/business/tenants
/business/invoices
/business/payments
/business/calendar
/business/reminders
/business/notifications
/business/managers
/business/business
/business/profile
```

### User / tenant module

```text
/user                            # Redirects to dashboard
/user/dashboard                  # Summary, quick access, unpaid invoices
/user/invoices                   # Tenant invoices sorted by date
/user/property                   # Booked property, unit, facilities, contacts, Maps
/user/profile                    # Tenant account details/logout
/user/payment/[id]               # Payment page from WhatsApp booking link
```

The user module uses the same blue visual theme as the business module. Desktop navigation is in the top header; mobile navigation is at the bottom.

## Authentication and authorization

- Login API: `src/app/api/auth/login/route.js`
- OTP verification API: `src/app/api/auth/verify-otp/route.js`
- Auth cookie: `ARP_Token`, HTTP-only, JWT, seven-day expiry.
- Route guard: `src/proxy.ts`.
- API routes normally call `getTokenValue(request)` from `src/utils/tokenHandler.ts`.
- Do not expose server credentials with `NEXT_PUBLIC_`.

OTPs are only delivered over WhatsApp (`utils/sendToWhatsApp.ts`), in every environment. There is no fixed test OTP and the code is never returned to the browser, so local login needs working Meta credentials in `.env.local`.

## Tenant data flow

The primary tenant endpoint is:

```text
GET /api/user/portal
```

File: `src/app/api/user/portal/route.ts`

It authenticates the logged-in tenant and returns:

```ts
{ user, booking, invoices }
```

`booking` is the latest active booking and populates `propertyId`, its `businessId.owner`, and `unitId`.

Use this endpoint for new tenant dashboard/profile/property/invoice work. Avoid depending on the old `rentities_tenant_booking_code` local-storage path except for WhatsApp payment links under `/user/payment/[id]`.

## Assistant (WhatsApp and in-app)

One rules-based engine in `lib/assistant/` answers both channels. It uses no AI service.

- `parse.ts` turns text into an intent; `owner.ts` and `tenant.ts` answer; `session.ts` holds the pending question or Yes/No for 15 minutes.
- WhatsApp comes in through `app/api/webhook/whatsapp/route.js`, the in-app chat (`/business/assistant`) through `POST /api/assistant`.
- The sender's WhatsApp number decides who they are. Owners see their business, managers only their properties, tenants only their stay. Keep every query inside `scope.filter`.
- Anything that messages a tenant, books a unit or marks rent paid must be confirmed with a one-time button.
- Meta redelivers webhooks: `WhatsAppMessage.waMessageId` is unique so nothing runs twice. The same collection keeps delivery errors.
- Replies are free-form messages, allowed only within 24 hours of the person's last message. Meta charges for them after 1,000 a month.

## UPI Autopay

`lib/autopay.ts` runs Razorpay recurring payments. Tenants approve at `/autopay/<payToken>` (no login), the daily cron requests debits
two days before the due date, and `/api/webhook/razerpay-invoice` settles results.

- Only for properties with `is_paymentRecieveSelf === false`. Admin sets this under Properties > Rent collection. The money lands in the
  Rentities Razorpay account; **there is no payout to owners yet**.
- `invoice.autopayStatus === "processing"` means a debit is on its way. Never collect, carry forward or mark that invoice paid.
- A debit whose result is unknown stays `processing` until `reconcileCharges` has asked Razorpay. Do not mark it failed on a timeout.
- Rent above ₹15,000 needs the tenant's approval in their UPI app every time. Mandates above ₹99,999 are not possible.

## Owner subscription payments

- `lib/subscription-payment.ts`: the owner pays a monthly invoice at `/business/subcription-invoices` through Razorpay Checkout. The money
  goes to the Rentities Razorpay account. It is separate from rent, which must keep reaching owners directly.
- Each invoice reuses one Razorpay order, so it can't be paid twice. Mark an invoice paid only after Razorpay says the payment is captured.
- The `payment.captured` event on `/api/webhook/razerpay-invoice` settles invoices when the owner closes the app too early.

## Tenant ID check and rental agreement

- **Never collect, store, log or show a full Aadhaar number.** UIDAI's rules forbid it for a business like ours. Pass every ID through
  `safeIdNumber` in `lib/identity.ts`, and lean user objects through `safeUser` before returning them.
- `lib/kyc.ts` checks Aadhaar in DigiLocker through Cashfree Secure ID (`/user/kyc`). It is hidden until `CASHFREE_VRS_*` is set. Only the
  name and last 4 digits are kept, and the tenant can delete them. It must stay optional: the owner can check another ID in person.
- `lib/agreement.ts` issues an agreement with every booking; the tenant presses Accept at `/user/agreement`. `models/Agreement.js` keeps each
  version. Never edit a saved version: changed rent, advance or check-in makes a new one that needs accepting again.

## Property schema and image behavior

Model: `models/Property.js`

The current location shape is nested:

```ts
location: {
  type: "Point",
  lat?: number,
  lng?: number,
  gmapLink?: string,
  address: string,
  city: string,
  state: string,
  country: string,
  zipCode?: string,
}
```

Older records may have flat `address`, `city`, `state`, `country`, and `zipCode` fields. UI code must support both during migration:

```ts
const location = property.location || property;
```

Property images are stored as objects such as:

```ts
{ id, url, delete_url }
```

Some old values may be plain strings or Cloudinary-style `secure_url`; use a fallback such as:

```ts
const first = property.images?.[0];
const imageUrl = typeof first === "string" ? first : first?.url || first?.secure_url;
```

Property create/update API: `src/app/api/property/route.js`.

- `PropertyFormModal.tsx` converts its flat form fields into the nested `location` object when saving.
- It includes an optional `gmapLink` input.
- Image uploads are base64 strings in `new_images`; API uploads them to Cloudinary.
- `existingImages` is only a transport field and is removed before persistence.

## Property reminder settings

- The settings button on a property card opens `PropertySettingsModal`. The list, including the "Soon" ones, is in `lib/property-reminders.ts`.
- `reminderSettings.whatsappRentInvoice === false` stops every automatic invoice message for that property (daily job and new bookings). A missing
  value means on. Reminders the owner sends by hand through the assistant still go out.

## Subscription plan modules

- `lib/plan-modules.ts` lists what a plan can include and its limits (`maxProperties` per owner, `maxUnits` and `maxTenants` per property;
  `null` is no limit). The admin sets them in the plan form under Admin > Pricing; owners see them when they change plan.
- `modules: null` means the admin has not set the plan yet. Reminder modules come from `lib/property-reminders.ts`; "Soon" ones can't be ticked.
- `lib/plan-access.ts` blocks owners outside their plan. A plan belongs to a property; managers and the assistant are business-wide and open when
  any property's plan has them. Call `moduleBlocked` or a `...LimitMessage` helper in every new API that adds something a module covers.
- Only new use is blocked. Existing units, tenants, managers, agreements and running Autopay stay as they are.
- `app/business/layout.tsx` locks the pages in `MODULE_PAGES`; add new module pages there.

## New items in the admin console

- `lib/admin-new-items.ts` lists the admin tables that count new records. `models/AdminSeen.js` keeps, per admin and table, the creation time
  of the newest record seen; anything created later is new. An admin who has never opened a table sees every record in it as new.
- The sidebar count comes from `GET /api/admin/new-items`. Opening a table calls `useNewItems`, which marks it as seen and shows the "New" chips
  until the admin leaves the page.
- Enquiries and Leads show the same `Lead` records but are marked as seen separately.

- Every property type has three plans: Free, Standard (₹29) and Pro (₹49) per unit a month. `STARTER_PLANS` in `lib/subscription-billing.ts`
  covers types with none saved; `scripts/set-plans.mjs` sets them in a database. The free days of a plan are its `trialDays`.

## Loading UI

Shared tenant skeleton: `src/app/user/loading.tsx`.

- App Router renders it while any `/user/*` route is loading.
- Dashboard and invoices explicitly use it while their client-side API calls are pending.
- Payment details use `FullscreenLoader` from `src/components/Loader.tsx`.

When adding a data-fetching user page, use the tenant skeleton rather than a text-only `Loading…` state.

## Environment variables

Create `.env.local`; never commit its values. Main keys used:

```dotenv
MONGODB_URI=
DB_USER_NAME=
DB_PASSWORD=
DB_NAME=
JWT_SECRET=

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_API_VERSION=v21.0
WHATSAPP_TEMPLATE_LANGUAGE=en_US
WHATSAPP_OTP_TEMPLATE_NAME=rentities_login_otp
WHATSAPP_INVOICE_TEMPLATE_NAME=rentities_invoice_due 
WHATSAPP_API_WEBHOOK_TOKEN=

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
YOUR_RAZORPAY_VIRTUAL_ACCOUNT=

NEXT_PUBLIC_SITE_URL=https://rentities.in
PUBLIC_GOOGLE_MAPS_API_KEY=
```

## Known implementation notes / suggested next checks

1. The new tenant quick-access buttons (Complaints, Co-guests, Events, Broadcasts) are currently UI entry points only; their backend/pages are not yet implemented.
2. Profile and Property pages have the shared route-level skeleton, but their own client fetches can still briefly show fallback content after hydration. If polishing, add explicit local `loaded` state and return `UserLoading` until `/api/user/portal` resolves.
3. Meta error `(#131008) Required parameter is missing` indicates a WhatsApp template/account configuration issue, not a client UI issue. Confirm the approved template’s exact parameters and that the access token has access to the WhatsApp Business Account / phone number ID.
4. Add `metadataBase` in root metadata before production to remove build warnings.
5. `src/app/api/public/route.js` includes some legacy flat property projections. Include `location` in projections whenever updating public property results.

## Design system (redesign branch)

- Colours, type, radius and shadows live only in `styles/tokens.css`. Use token classes
  (`bg-primary`, `text-muted-foreground`, `bg-success-soft`, `border-border`), never raw
  palette classes or hex values. The website (`../rentities web/src/styles/`) keeps a copy.
- Admin is black and white: `app/admin/layout.tsx` sets `data-theme="admin"`, which remaps tokens.
- Statuses: `<StatusBadge status=... />` with colours from `lib/status.ts`
  (paid/available/active green, pending/due amber, overdue/expired red).
- Shared pieces: `components/ui/` (Button, Input, Select, Card, Badge, Dialog = bottom sheet on
  phones, Skeleton, EmptyState, StatCard), `components/layout/` (PageContainer, PageHeader,
  MobileTabBar/DesktopNav), `components/tenant/`, `lib/format.ts` (formatMoney, formatDate).
- `styles/legacy.css` is a temporary bridge for un-migrated pages; delete blocks as pages move.
- Note: the code lives at the repo root (`app/`, `components/`, `lib/`), not under `src/`.

## Engineering conventions

- Use `apiFetch()` for browser requests requiring the auth cookie.
- Use `getTokenValue()` in protected API routes.
- Keep owner/manager pages under `/business`; `/owner` is legacy compatibility in the proxy.
- Build after code changes: `npm run build`.
- Do not delete user work or reset the worktree; inspect existing modifications first.
