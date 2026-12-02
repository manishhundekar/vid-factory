import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { isAuthConfigured } from "@/lib/authToken";

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json({
    authenticated,
    configured: isAuthConfigured(),
  });
}
