import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { signToken } from "../helpers/mocks";

function visit(path: string, role?: string) {
  const headers: Record<string, string> = {};
  if (role) headers.cookie = `ARP_Token=${signToken({ id: "u1", role })}`;
  const response = proxy(new NextRequest(`http://localhost${path}`, { headers }));
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : null;
}

describe("route guard (proxy.ts)", () => {
  it("lets signed-out visitors reach the auth pages", () => {
    expect(visit("/auth/login")).toBeNull();
    expect(visit("/auth/verify-otp")).toBeNull();
  });

  it("sends signed-out visitors to login", () => {
    expect(visit("/")).toBe("/auth/login");
    expect(visit("/business/dashboard")).toBe("/auth/login");
    expect(visit("/user/invoices")).toBe("/auth/login");
  });

  it.each([
    ["Admin", "/admin/dashboard"],
    ["Owner", "/business/dashboard"],
    ["Manager", "/business/dashboard"],
    ["User", "/user/dashboard"],
  ])("sends a signed-in %s from the auth pages to %s", (role, dashboard) => {
    expect(visit("/auth/login", role)).toBe(dashboard);
    expect(visit("/", role)).toBe(dashboard);
  });

  it("keeps each role inside its own area", () => {
    expect(visit("/business/invoices", "Owner")).toBeNull();
    expect(visit("/business/invoices", "Manager")).toBeNull();
    expect(visit("/user/dashboard", "User")).toBeNull();
    expect(visit("/admin/dashboard", "Admin")).toBeNull();

    expect(visit("/business/invoices", "User")).toBe("/auth/login");
    expect(visit("/user/dashboard", "Owner")).toBe("/auth/login");
    expect(visit("/admin/dashboard", "Owner")).toBe("/auth/admin-login");
    expect(visit("/owner/anything", "User")).toBe("/auth/login");
  });

  it("treats an invalid token as signed out", () => {
    const response = proxy(
      new NextRequest("http://localhost/business/dashboard", { headers: { cookie: "ARP_Token=garbage" } })
    );
    expect(new URL(response.headers.get("location")!).pathname).toBe("/auth/login");
  });
});
