import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import connectMongoDB from "@/lib/db";
import UserModel from "@/models/User";
import { BusinessModel } from "@/models/Business";
import { env } from "@/environment";
import { UserRoles } from "@/utils/contants";

const maxAge = 7 * 24 * 60 * 60;

function matchesPassword(password: string, storedPassword?: string) {
  if (!storedPassword) return false;
  if (storedPassword.startsWith("scrypt$")) {
    const [, salt, expected] = storedPassword.split("$");
    const actual = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
  }
  const provided = Buffer.from(password);
  const stored = Buffer.from(storedPassword);
  return provided.length === stored.length && crypto.timingSafeEqual(provided, stored);
}

export const authOptions: NextAuthOptions = {
  secret: env.JWT_SECRET,
  session: { strategy: "jwt", maxAge },
  // Keep the established cookie name so existing protected APIs continue to work
  // while login is handled by Auth.js.
  cookies: {
    sessionToken: {
      name: "ARP_Token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  jwt: {
    encode: async ({ token, secret, maxAge: tokenMaxAge }) =>
      jwt.sign(token || {}, secret, { expiresIn: tokenMaxAge || maxAge }),
    decode: async ({ token, secret }) => {
      if (!token) return null;
      try {
        return jwt.verify(token, secret) as Record<string, unknown>;
      } catch {
        return null;
      }
    },
  },
  providers: [
    CredentialsProvider({
      id: "whatsapp-otp",
      name: "WhatsApp OTP",
      credentials: {
        phone: { label: "Phone", type: "tel" },
        countryCode: { label: "Country code", type: "text" },
        otp: { label: "Verification code", type: "text" },
      },
      async authorize(credentials) {
        const phone = credentials?.phone?.trim();
        const countryCode = credentials?.countryCode?.trim();
        const otp = credentials?.otp?.trim();
        if (!phone || !countryCode || !otp) return null;

        await connectMongoDB();
        const user = await UserModel.findOne({ phone, countryCode });
        if (!user || user.disabled || user.deleted) return null;

        const isLocalTestAccount = process.env.NODE_ENV !== "production" && ["8547929822", "9947929822"].includes(phone);
        const isDefaultOtp = isLocalTestAccount && otp === "109876";
        const expired = new Date() > new Date(user.otpExpireTime || 0);
        if ((!isDefaultOtp && expired) || (!isDefaultOtp && user.otp !== otp)) return null;

        const business = user.businessId
          ? await BusinessModel.findById(user.businessId).select("subscription.plan")
          : null;

        await UserModel.findByIdAndUpdate(user._id, { $unset: { otp: 1, otpExpireTime: 1 }, $set: { otpVerified: true } });

        return {
          id: String(user._id),
          name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || phone,
          role: user.role,
          businessId: user.businessId ? String(user.businessId) : "",
          subscriptionPlan: business?.subscription?.plan || "",
        } as any;
      },
    }),
    CredentialsProvider({
      id: "admin-password",
      name: "Administrator password",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const username = credentials?.username?.trim();
        const password = credentials?.password;
        if (!username || !password) return null;

        await connectMongoDB();
        const user = await UserModel.findOne({ $or: [{ username }, { email: username }] });
        if (
          !user ||
          user.role !== UserRoles.ADMIN ||
          user.disabled ||
          user.deleted ||
          !matchesPassword(password, user.password)
        ) {
          return null;
        }

        return {
          id: String(user._id),
          name: user.username || user.email || "Administrator",
          role: user.role,
          businessId: user.businessId ? String(user.businessId) : "",
          subscriptionPlan: "",
        } as any;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.businessId = (user as any).businessId;
        token.subscriptionPlan = (user as any).subscriptionPlan;
      }
      return token;
    },
    async session({ session, token }) {
      (session.user as any).id = token.id || token.sub;
      (session.user as any).role = token.role;
      (session.user as any).businessId = token.businessId;
      (session.user as any).subscriptionPlan = token.subscriptionPlan;
      return session;
    },
  },
  pages: { signIn: "/auth/login" },
};
