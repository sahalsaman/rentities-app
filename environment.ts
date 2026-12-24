

export const env: any = {
    ENV: process.env.ENV,
    DB_PASSWORD: process.env.DB_PASSWORD,
    DB_USER_NAME: process.env.DB_USER_NAME,
    DB_NAME: process.env.DB_NAME,
    // JWT_SECRET is retained for backwards compatibility; current deployments use AUTH_SECRET.
    JWT_SECRET: process.env.JWT_SECRET || process.env.AUTH_SECRET || process.env.SESSION_SECRET,

    // Cloudinary is used for all server-side image uploads.
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,

    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    // The legacy name is accepted during the Wabis-to-Meta migration. New
    // deployments should use WHATSAPP_ACCESS_TOKEN exclusively.
    WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_USER_TOKEN,
    WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION || "v25.0",
    WHATSAPP_TEMPLATE_LANGUAGE: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en_US",
    WHATSAPP_OTP_TEMPLATE_LANGUAGE: process.env.WHATSAPP_OTP_TEMPLATE_LANGUAGE || "en_US",
    WHATSAPP_INVOICE_TEMPLATE_LANGUAGE: process.env.WHATSAPP_INVOICE_TEMPLATE_LANGUAGE || "en",
    // Fills {{2}} in the OTP template: "This is your OTP code for {{2}}".
    WHATSAPP_OTP_PURPOSE_TEXT: process.env.WHATSAPP_OTP_PURPOSE_TEXT || "Rentities login",
    WHATSAPP_OTP_TEMPLATE_NAME: process.env.WHATSAPP_OTP_TEMPLATE_NAME || "rentities_login_otp",
    WHATSAPP_INVOICE_TEMPLATE_NAME: process.env.WHATSAPP_INVOICE_TEMPLATE_NAME || "rentities_invoice_due",
    WHATSAPP_API_WEBHOOK_TOKEN: process.env.WHATSAPP_API_WEBHOOK_TOKEN,
    WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
    CRON_SECRET: process.env.CRON_SECRET,

    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET:process.env.RAZORPAY_WEBHOOK_SECRET,
    // Used on UPI Autopay debits for tenants without an email (Razorpay requires one).
    AUTOPAY_FALLBACK_EMAIL: process.env.AUTOPAY_FALLBACK_EMAIL || "hello@rentities.in",
    YOUR_RAZORPAY_VIRTUAL_ACCOUNT: process.env.YOUR_RAZORPAY_VIRTUAL_ACCOUNT,

    // Cashfree Secure ID, for Aadhaar e-KYC through DigiLocker. These are not the payment gateway keys.
    CASHFREE_VRS_CLIENT_ID: process.env.CASHFREE_VRS_CLIENT_ID,
    CASHFREE_VRS_CLIENT_SECRET: process.env.CASHFREE_VRS_CLIENT_SECRET,
    CASHFREE_VRS_PUBLIC_KEY: process.env.CASHFREE_VRS_PUBLIC_KEY,
    CASHFREE_VRS_ENV: process.env.CASHFREE_VRS_ENV,

    PUBLIC_GOOGLE_MAPS_API_KEY:process.env.PUBLIC_GOOGLE_MAPS_API_KEY,

    // Resend (https://resend.com) for invoice emails — server-only.
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    // e.g. "Rentities <invoices@mail.rentities.in>" on a domain verified in Resend.
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    // Optional; defaults to the business owner's email.
    RESEND_REPLY_TO: process.env.RESEND_REPLY_TO,
    // Base URL used in "Pay now" links inside emails.
    APP_URL: process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://app.rentities.in",
    // Public marketing site; hosts the no-login tenant payment page (/user/<payToken>/payments).
    SITE_URL: process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://rentities.in",

    IMAGE_UPI_QR: "upi-qr",
    IMAGE_PROPERTIES: "properties",
}
