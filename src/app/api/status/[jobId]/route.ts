import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  assertSafeJobId,
  isLocalRenderEnabled,
  localFileExists,
  readLocalJson,
} from "@/lib/localRender";
import { getJsonFromR2, isR2Configured, objectExistsInR2 } from "@/lib/r2";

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
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  let jobId: string;
  try {
    jobId = assertSafeJobId((await context.params).jobId);
  } catch {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }

  const outputKey = `renders/${jobId}.mp4`;
  const statusKey = `jobs/${jobId}/status.json`;

  const [localStatus, localVideoReady, r2Status, r2VideoReady] =
    await Promise.all([
      readLocalJson<JobStatus>(statusKey),
      localFileExists(outputKey),
      isR2Configured() ? getJsonFromR2<JobStatus>(statusKey) : Promise.resolve(null),
      isR2Configured() ? objectExistsInR2(outputKey) : Promise.resolve(false),
    ]);

  const statusObj = isLocalRenderEnabled()
    ? localStatus || r2Status
    : r2Status || localStatus;
  const videoReady = localVideoReady || r2VideoReady;

  const downloadUrl = videoReady
    ? `/api/video/${encodeURIComponent(jobId)}`
    : null;

  return NextResponse.json(
    {
      jobId,
      stage: videoReady ? "ready" : statusObj?.stage || "queued",
      progress: videoReady ? 100 : statusObj?.progress || 10,
      message:
        statusObj?.message ||
        (videoReady
          ? "Render complete"
          : isLocalRenderEnabled()
          ? "Running on local machine..."
          : "Waiting on cloud runner..."),
      error: statusObj?.error || null,
      videoReady,
      downloadUrl,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
