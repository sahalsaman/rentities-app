import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { planAccess } from "@/lib/plan-access";
import { unauthorized } from "@/lib/security";
import { getTokenValue } from "@/utils/tokenHandler";

/** Which modules the selected property (?propertyId=) and the whole business can use. */
export async function GET(request: Request) {
  const user: any = getTokenValue(request);
  if (!user?.businessId) return unauthorized();
  try {
    await connectMongoDB();
    return NextResponse.json(await planAccess(user.businessId, new URL(request.url).searchParams.get("propertyId")));
  } catch (error) {
    console.error("GET /api/subscription/access error:", error);
    return NextResponse.json({ message: "Failed to load the plan" }, { status: 500 });
  }
}
