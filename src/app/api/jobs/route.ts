import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  getJsonFromR2,
  isR2Configured,
  putJsonToR2,
} from "@/lib/r2";
import { ReelManifest, ReelManifestSchema } from "@/lib/timelineSchema";

export const dynamic = "force-dynamic";

export interface SavedJobSummary {
  jobId: string;
  topicTitle: string;
  createdAt: string;
  voiceProfile: string;
  videoEngine: string;
  sceneCount: number;
  imageCount: number;
}

const INDEX_KEY = "jobs/index.json";

export async function GET(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ jobs: [], manifest: null, r2Configured: false });
  }

  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");

  if (jobId) {
    const manifest = await getJsonFromR2<ReelManifest>(`jobs/${jobId}/manifest.json`);
    return NextResponse.json(
      { manifest },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const jobs = (await getJsonFromR2<SavedJobSummary[]>(INDEX_KEY)) || [];
  return NextResponse.json(
    { jobs, r2Configured: true },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ saved: false, r2Configured: false });
  }

  try {
    const manifest = ReelManifestSchema.parse(await req.json());
    await putJsonToR2(`jobs/${manifest.jobId}/manifest.json`, manifest);

    const existing = (await getJsonFromR2<SavedJobSummary[]>(INDEX_KEY)) || [];
    const summary: SavedJobSummary = {
      jobId: manifest.jobId,
      topicTitle: manifest.topicTitle,
      createdAt: manifest.createdAt,
      voiceProfile: manifest.settings.voiceProfile,
      videoEngine: manifest.settings.videoEngine,
      sceneCount: manifest.scenes.length,
      imageCount: Object.keys(manifest.assetKeys?.imagenStills || {}).length,
    };

    const updated = [
      summary,
      ...existing.filter((j) => j.jobId !== manifest.jobId),
    ].slice(0, 20);

    await putJsonToR2(INDEX_KEY, updated);
    return NextResponse.json({ saved: true, jobs: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save draft";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
