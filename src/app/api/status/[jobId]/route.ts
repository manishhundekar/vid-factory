import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  createPresignedGetUrl,
  getJsonFromR2,
  objectExistsInR2,
} from "@/lib/r2";

export const dynamic = "force-dynamic";

interface JobStatus {
  jobId: string;
  stage: string;
  progress: number;
  message?: string;
  error?: string;
  updatedAt?: string;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { jobId } = await context.params;
  const outputKey = `renders/${jobId}.mp4`;

  const [statusObj, videoReady] = await Promise.all([
    getJsonFromR2<JobStatus>(`jobs/${jobId}/status.json`),
    objectExistsInR2(outputKey),
  ]);

  let downloadUrl: string | null = null;
  if (videoReady) {
    downloadUrl = await createPresignedGetUrl(outputKey);
  }

  return NextResponse.json(
    {
      jobId,
      stage: videoReady ? "ready" : statusObj?.stage || "queued",
      progress: videoReady ? 100 : statusObj?.progress || 10,
      message:
        statusObj?.message ||
        (videoReady ? "Render complete" : "Waiting on cloud runner..."),
      error: statusObj?.error || null,
      videoReady,
      downloadUrl,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
