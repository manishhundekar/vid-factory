export interface ModelOption {
  id: string;
  label: string;
  kind: "text" | "image";
  freeTier: boolean;
  notes?: string;
}

const PAID_ONLY_PATTERNS = [
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-4-argon",
  "gemini-3-pro-image",
  "gemini-nano-banana",
  "flash-lite-image",
  "flash-image",
  "-image",
  "gemini-omni",
  "genie-",
  "lyria-",
];

export function isFreeTierModel(id: string): boolean {
  const lower = id.toLowerCase();
  if (PAID_ONLY_PATTERNS.some((p) => lower.includes(p))) return false;
  return (
    lower.includes("flash-lite") ||
    lower.includes("flash") ||
    lower.includes("gemini-4-hydrogen")
  );
}

// Curated active models (used if live models.list() cannot be reached)
export const CURATED_TEXT_MODELS: ModelOption[] = [
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Free Tier Recommended)",
    kind: "text",
    freeTier: true,
    notes: "Fast multimodal storyboard & JSON generation on free Google API key",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash-Lite (Free Tier Ultra-Fast)",
    kind: "text",
    freeTier: true,
    notes: "Highest free-tier daily throughput for rapid drafts",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Free Tier Fast)",
    kind: "text",
    freeTier: true,
    notes: "Balanced low-latency free tier model",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon (Paid Key — Pro Reasoning)",
    kind: "text",
    freeTier: false,
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon (Paid Key — Deep Reasoning)",
    kind: "text",
    freeTier: false,
  },
];

export const CURATED_IMAGE_MODELS: ModelOption[] = [
  {
    id: "gemini-3.1-flash-lite-image",
    label: "Gemini 3.1 Flash-Lite Image (Paid Key)",
    kind: "image",
    freeTier: false,
  },
  {
    id: "gemini-nano-banana-2.1",
    label: "Gemini Nano Banana 2.1 (Paid Key — 1K/2K/4K)",
    kind: "image",
    freeTier: false,
  },
  {
    id: "gemini-3-pro-image",
    label: "Gemini 3 Pro Image (Paid Key — High Fidelity)",
    kind: "image",
    freeTier: false,
  },
];

export const DEFAULT_TEXT_MODEL = "gemini-4-hydrogen";
export const DEFAULT_FREE_TEXT_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

export function normalizeModelId(rawName: string): string {
  return rawName.replace(/^models\//i, "").trim();
}

export function isRetiredOrUnsupportedModel(id: string): boolean {
  const lower = id.toLowerCase();
  return (
    lower.includes("gemini-1.") ||
    lower.includes("gemini-2.0") ||
    lower.includes("gemini-pro") ||
    lower.includes("imagen-3") ||
    lower.includes("imagen-4") ||
    lower.includes("embedding") ||
    lower.includes("aqa") ||
    lower.includes("lyria") ||
    lower.includes("veo") ||
    lower.includes("-tts") ||
    lower.includes("decision")
  );
}

export function classifyLiveModel(
  rawName: string,
  displayName?: string,
  supportedActions: string[] = []
): ModelOption | null {
  const id = normalizeModelId(rawName);
  if (!id || isRetiredOrUnsupportedModel(id)) return null;

  const lower = id.toLowerCase();
  const actions = supportedActions.map((a) => a.toLowerCase());

  if (lower.includes("image") || lower.includes("nano-banana")) {
    if (
      actions.length === 0 ||
      actions.includes("generatecontent") ||
      actions.includes("predict")
    ) {
      return {
        id,
        label: displayName ? `${displayName} (${id})` : id,
        kind: "image",
        freeTier: false,
      };
    }
    return null;
  }

  if (
    lower.startsWith("gemini-") &&
    (actions.length === 0 || actions.includes("generatecontent"))
  ) {
    const free = isFreeTierModel(id);
    return {
      id,
      label: displayName
        ? `${displayName} (${free ? "Free" : "Paid"})`
        : `${id} (${free ? "Free" : "Paid"})`,
      kind: "text",
      freeTier: free,
    };
  }

  return null;
}
