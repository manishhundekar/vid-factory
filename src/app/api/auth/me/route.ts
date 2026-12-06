import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { isAuthConfigured } from "@/lib/authToken";
import { isLocalRenderEnabled } from "@/lib/localRender";

export const dynamic = "force-dynamic";

export async function GET() {
  const localMode = isLocalRenderEnabled();
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json(
    {
      authenticated,
      configured: localMode ? true : isAuthConfigured(),
      localMode,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
