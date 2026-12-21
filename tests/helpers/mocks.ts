import { vi } from "vitest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

/**
 * A stand-in for a Mongoose query: chainable (.populate/.sort/.lean/.select...) and awaitable.
 */
export function query<T>(result: T) {
  const q: any = {};
  for (const method of ["populate", "sort", "lean", "select", "limit", "skip"]) {
    q[method] = vi.fn(() => q);
  }
  q.exec = () => Promise.resolve(result);
  q.then = (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject);
  return q;
}

/** A model object whose static methods are all mocks. Set return values per test. */
export function makeModel() {
  const methods = [
    "find",
    "findOne",
    "findById",
    "findOneAndUpdate",
    "findByIdAndUpdate",
    "findOneAndDelete",
    "create",
    "insertMany",
    "exists",
    "countDocuments",
    "aggregate",
    "updateMany",
  ] as const;
  return Object.fromEntries(methods.map((m) => [m, vi.fn()])) as Record<(typeof methods)[number], ReturnType<typeof vi.fn>>;
}

export const oid = () => new mongoose.Types.ObjectId().toString();

export type TokenPayload = { id: string; role: string; businessId?: string; subscriptionPlan?: string };

export function signToken(payload: TokenPayload) {
  return jwt.sign({ businessId: "", ...payload }, process.env.JWT_SECRET as string, { expiresIn: "7d" });
}

type RequestOptions = { method?: string; body?: unknown; rawBody?: string; token?: string; headers?: Record<string, string> };

/** Builds a Request like the ones the App Router hands to route handlers. */
export function makeRequest(path: string, { method = "GET", body, rawBody, token, headers = {} }: RequestOptions = {}) {
  const h: Record<string, string> = { ...headers };
  if (token) h.cookie = `ARP_Token=${token}`;
  let payload: string | undefined = rawBody;
  if (body !== undefined) {
    payload = JSON.stringify(body);
    h["content-type"] = "application/json";
  }
  return new Request(`http://localhost${path}`, { method, headers: h, body: payload });
}

/** A fetch mock that answers with one JSON response. */
export function jsonFetch(data: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } }));
}
