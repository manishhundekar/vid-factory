export interface ModelOption {
  id: string;
  label: string;
  kind: "text" | "image";
  notes?: string;
}

// Curated active models as of late 2026 (used only if live models.list() cannot be reached)
export const CURATED_TEXT_MODELS: ModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Recommended Free/Fast)",
    kind: "text",
    notes: "Fast, low-cost multimodal default",
  },
  {
    id: "gemini-3.6-flash",
    label: "Gemini 3.6 Flash",
    kind: "text",
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    kind: "text",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Reasoning)",
    kind: "text",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon (Flagship)",
    kind: "text",
  },
];

export const CURATED_IMAGE_MODELS: ModelOption[] = [
  {
    id: "gemini-3.1-flash-image",
    label: "Gemini 3.1 Flash Image (Recommended)",
    kind: "image",
  },
  {
    id: "gemini-3-pro-image",
    label: "Gemini 3 Pro Image (High Fidelity)",
    kind: "image",
  },
  {
    id: "gemini-nano-banana-2.1",
    label: "Gemini Nano Banana 2.1",
    kind: "image",
  },
];

export const DEFAULT_TEXT_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-image";

export function normalizeModelId(rawName: string): string {
  return rawName.replace(/^models\//i, "").trim();
}

export function isRetiredOrUnsupportedModel(id: string): boolean {
  const lower = id.toLowerCase();
  return (
    lower.includes("gemini-1.") ||
    lower.includes("gemini-2.0") ||
    lower.includes("gemini-2.5-flash") ||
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
      };
    }
    return null;
  }

  if (
    lower.startsWith("gemini-") &&
    (actions.length === 0 || actions.includes("generatecontent"))
  ) {
    return {
      id,
      label: displayName ? `${displayName} (${id})` : id,
      kind: "text",
    };
  }

  return null;
}
