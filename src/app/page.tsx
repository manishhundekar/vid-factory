"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, LogOut } from "lucide-react";
import { CharacterStyleLab } from "@/components/studio/CharacterStyleLab";
import { DirectorWorkspace } from "@/components/studio/DirectorWorkspace";
import {
  DiscoveryDesk,
  FilteredStory,
  TrendsResponse,
} from "@/components/studio/DiscoveryDesk";
import { FreeApiGuide } from "@/components/studio/FreeApiGuide";
import { PasscodeGate } from "@/components/studio/PasscodeGate";
import { ProjectsHistoryView } from "@/components/studio/ProjectsHistoryView";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import {
  CharacterProfile,
  DEFAULT_CHARACTERS,
  getStylePreset,
  injectCharacterDnaIntoPrompt,
  VideoStylePreset,
} from "@/lib/creativeCatalog";
import {
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
  DEFAULT_FREE_TEXT_MODEL,
  isFreeTierModel,
  ModelOption,
} from "@/lib/geminiModels";
import { INDIAN_STATES } from "@/lib/indiaCatalog";
import {
  buildLocalProjectHistoryItem,
  formatBytes,
  ProjectHistoryItem,
  R2UsageClientSummary,
} from "@/lib/projectHistory";
import { ReelManifest } from "@/lib/timelineSchema";

const WORKSPACE_STORAGE_KEY = "reel_studio_workspace_v2";
const CHARACTERS_STORAGE_KEY = "reel_studio_characters_v1";
const LOCAL_PROJECTS_STORAGE_KEY = "reel_studio_projects_v1";

type StudioTab = "director" | "discovery" | "projects" | "characters" | "freeapi";

interface SavedJobSummary {
  jobId: string;
  topicTitle: string;
  createdAt: string;
  voiceProfile: string;
  videoEngine: string;
  sceneCount: number;
  imageCount: number;
}

export default function StudioPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");

  const [activeTab, setActiveTab] = useState<StudioTab>("director");

  const [settings, setSettings] = useState<AdminSettings>(
    DEFAULT_ADMIN_SETTINGS
  );
  const [textModels, setTextModels] =
    useState<ModelOption[]>(CURATED_TEXT_MODELS);
  const [imageModels, setImageModels] =
    useState<ModelOption[]>(CURATED_IMAGE_MODELS);
  const [selectedTextModel, setSelectedTextModel] = useState(
    DEFAULT_ADMIN_SETTINGS.textModel
  );
  const [selectedImageModel, setSelectedImageModel] = useState(
    DEFAULT_ADMIN_SETTINGS.imageModel
  );
  const [modelSource, setModelSource] = useState("curated");
  const [freeKeyOnlyMode, setFreeKeyOnlyMode] = useState(true);
  const [sessionApiCalls, setSessionApiCalls] = useState(0);

  // Flexible Creative State (Styles & Character Cast Bible)
  const [stylePreset, setStylePreset] = useState<VideoStylePreset>("cinema");
  const [customArtDirection, setCustomArtDirection] = useState(
    getStylePreset("cinema").defaultDirective
  );
  const [sceneCountHint, setSceneCountHint] = useState<
    "quick" | "auto" | "story"
  >("auto");
  const [characters, setCharacters] =
    useState<CharacterProfile[]>(DEFAULT_CHARACTERS);
  const [activeCastIds, setActiveCastIds] = useState<string[]>(["char_aarav"]);
  const [savingCharacters, setSavingCharacters] = useState(false);

  // Multi-layer India Discovery Filters
  const [selectedState, setSelectedState] = useState("national");
  const [selectedCats, setSelectedCats] = useState<string[]>([
    "breaking_policy",
    "tech_ai",
    "finance_markets",
  ]);
  const [feedLang, setFeedLang] = useState<"en" | "hi" | "kn" | "all">("en");
  const [timeWindow, setTimeWindow] = useState<"6h" | "24h" | "7d">("24h");
  const [viralAngle, setViralAngle] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [useAiRank, setUseAiRank] = useState(false);

  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [loadingTrends, setLoadingTrends] = useState(false);
  const [savedJobs, setSavedJobs] = useState<SavedJobSummary[]>([]);

  // Projects History & R2 Free-Tier Guardrail State
  const [r2Projects, setR2Projects] = useState<ProjectHistoryItem[]>([]);
  const [localManifests, setLocalManifests] = useState<ReelManifest[]>([]);
  const [r2Usage, setR2Usage] = useState<R2UsageClientSummary | null>(null);
  const [r2Configured, setR2Configured] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);

  // Director / Audio / Render State
  const [topic, setTopic] = useState("");
  const [selectedHookNote, setSelectedHookNote] = useState("");
  const [audioMode, setAudioMode] = useState<
    "synth_thriller_bed" | "r2_cc0" | "custom_r2_mp3" | "ig_native_bpm_sync"
  >("synth_thriller_bed");
  const [targetBpm, setTargetBpm] = useState(128);
  const [igAudioTitle, setIgAudioTitle] = useState("");
  const [customBgmKey, setCustomBgmKey] = useState("");

  const [manifest, setManifest] = useState<ReelManifest | null>(null);
  const [imagenPreviews, setImagenPreviews] = useState<Record<string, string>>(
    {}
  );
  const [busyMsg, setBusyMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  const [renderStatus, setRenderStatus] = useState<{
    jobId: string;
    stage: string;
    progress: number;
    message: string;
    downloadUrl: string | null;
    videoReady: boolean;
  } | null>(null);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? "" : prev));
    }, 3000);
  }

  const loadTrends = useCallback(
    async (overrideModel?: string, forceRefresh = false) => {
      setLoadingTrends(true);
      setErrorMsg("");
      try {
        const params = new URLSearchParams({
          state: selectedState,
          categories: selectedCats.join(","),
          lang: feedLang,
          timeWindow,
          angle: viralAngle,
          q: keyword,
          aiRank: useAiRank ? "1" : "0",
          textModel: overrideModel || selectedTextModel,
          refresh: forceRefresh ? "1" : "0",
        });
        const res = await fetch(`/api/trends?${params.toString()}`);
        if (res.status === 401) {
          setAuthed(false);
          return;
        }
        if (!res.ok) {
          const d = await res.json();
          throw new Error(d.error || "Failed to load filtered stories");
        }
        setTrends(await res.json());
        if (useAiRank) setSessionApiCalls((c) => c + 1);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load stories"
        );
      } finally {
        setLoadingTrends(false);
      }
    },
    [
      selectedState,
      selectedCats,
      feedLang,
      timeWindow,
      viralAngle,
      keyword,
      useAiRank,
      selectedTextModel,
    ]
  );

  // Persist workspace locally so page refreshes burn 0 Gemini tokens
  useEffect(() => {
    if (!authed) return;
    try {
      localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify({
          topic,
          selectedHookNote,
          manifest,
          trends,
          renderStatus,
          selectedState,
          selectedCats,
          feedLang,
          timeWindow,
          viralAngle,
          stylePreset,
          customArtDirection,
          activeCastIds,
          freeKeyOnlyMode,
        })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [
    authed,
    topic,
    selectedHookNote,
    manifest,
    trends,
    renderStatus,
    selectedState,
    selectedCats,
    feedLang,
    timeWindow,
    viralAngle,
    stylePreset,
    customArtDirection,
    activeCastIds,
    freeKeyOnlyMode,
  ]);

  const upsertLocalManifest = useCallback((nextManifest: ReelManifest) => {
    setLocalManifests((prev) => {
      const updated = [
        nextManifest,
        ...prev.filter((m) => m.jobId !== nextManifest.jobId),
      ].slice(0, 30);
      try {
        localStorage.setItem(
          LOCAL_PROJECTS_STORAGE_KEY,
          JSON.stringify(updated)
        );
      } catch {
        // Ignore quota errors
      }
      return updated;
    });
  }, []);

  const loadProjectsHistory = useCallback(async (forceRefresh = false) => {
    setLoadingProjects(true);
    try {
      const url = `/api/jobs?details=1${forceRefresh ? "&refresh=1" : ""}`;
      const res = await fetch(url);
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setR2Configured(Boolean(data.r2Configured));
        if (data.jobs) setSavedJobs(data.jobs);
        if (Array.isArray(data.projects)) setR2Projects(data.projects);
        if (data.r2Usage) setR2Usage(data.r2Usage);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  async function saveManifestDraftToR2(nextManifest: ReelManifest) {
    upsertLocalManifest(nextManifest);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextManifest),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.jobs) setSavedJobs(d.jobs);
      }
    } catch {
      // Non-blocking R2 draft save
    }
  }

  async function loadSavedJobFromR2(jobId: string) {
    if (!jobId) return;
    // Check local history first if R2 is not configured
    const localMatch = localManifests.find((m) => m.jobId === jobId);
    if (!r2Configured && localMatch) {
      setManifest(localMatch);
      setTopic(localMatch.topicTitle || "");
      if (localMatch.stylePreset) setStylePreset(localMatch.stylePreset);
      if (localMatch.customArtDirection) {
        setCustomArtDirection(localMatch.customArtDirection);
      }
      setActiveTab("director");
      showToast("Restored project from local cache (0 tokens used).");
      return;
    }

    setBusyMsg(`Restoring saved project ${jobId} (0 tokens)...`);
    try {
      const [jobRes, statusRes] = await Promise.all([
        fetch(`/api/jobs?jobId=${encodeURIComponent(jobId)}`),
        fetch(`/api/status/${encodeURIComponent(jobId)}`),
      ]);
      let restoredManifest: ReelManifest | null = null;
      if (jobRes.ok) {
        const d = await jobRes.json();
        if (d.manifest) restoredManifest = d.manifest;
      }
      if (!restoredManifest && localMatch) {
        restoredManifest = localMatch;
      }
      if (restoredManifest) {
        setManifest(restoredManifest);
        setTopic(restoredManifest.topicTitle || "");
        if (restoredManifest.stylePreset) {
          setStylePreset(restoredManifest.stylePreset);
        }
        if (restoredManifest.customArtDirection) {
          setCustomArtDirection(restoredManifest.customArtDirection);
        }
        setActiveTab("director");
        showToast("Restored saved project from cache (0 tokens used).");
      } else {
        setErrorMsg(`Manifest for ${jobId} was not found in R2 or local cache.`);
      }
      if (statusRes.ok) {
        const st = await statusRes.json();
        if (st.videoReady || st.stage !== "queued") {
          setRenderStatus(st);
        } else {
          setRenderStatus(null);
        }
      }
    } finally {
      setBusyMsg("");
    }
  }

  async function handleDeleteProject(
    jobId: string,
    storageSource: "r2" | "local"
  ) {
    setErrorMsg("");
    // Remove from local history too
    setLocalManifests((prev) => {
      const next = prev.filter((m) => m.jobId !== jobId);
      try {
        localStorage.setItem(LOCAL_PROJECTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (storageSource === "local" || !r2Configured) {
      showToast(`Deleted local project ${jobId}.`);
      return;
    }

    const res = await fetch("/api/jobs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_project", jobId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to delete project from R2.");
      return;
    }
    if (data.r2Usage) setR2Usage(data.r2Usage);
    setR2Projects((prev) => prev.filter((p) => p.jobId !== jobId));
    setSavedJobs((prev) => prev.filter((j) => j.jobId !== jobId));
    showToast(
      `Deleted project ${jobId} · Reclaimed ${formatBytes(data.freedBytes || 0)}.`
    );
  }

  async function handlePruneMp4(jobId: string) {
    setErrorMsg("");
    const res = await fetch("/api/jobs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "prune_mp4", jobId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to prune MP4.");
      return;
    }
    if (data.r2Usage) setR2Usage(data.r2Usage);
    showToast(
      `Pruned MP4 (${formatBytes(data.freedBytes || 0)} freed) — storyboard & stills kept reusable.`
    );
    await loadProjectsHistory(true);
  }

  async function handleClearTrendsCache() {
    setErrorMsg("");
    const res = await fetch("/api/jobs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_cache" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to clear trends cache.");
      return;
    }
    if (data.r2Usage) setR2Usage(data.r2Usage);
    showToast(
      `Cleared ${data.deletedCount || 0} cached feeds (${formatBytes(
        data.freedBytes || 0
      )} freed).`
    );
  }

  async function handlePruneOldestMp4s(keepLatest: number) {
    setErrorMsg("");
    const res = await fetch("/api/jobs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "prune_oldest_mp4s", keepLatest }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to prune older MP4s.");
      return;
    }
    if (data.r2Usage) setR2Usage(data.r2Usage);
    showToast(
      `Pruned ${data.deletedCount || 0} old MP4 renders (${formatBytes(
        data.freedBytes || 0
      )} freed) · All drafts & stills kept.`
    );
    await loadProjectsHistory(true);
  }

  async function bootstrapAuthedSession() {
    let restoredTrends = false;
    try {
      const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.topic) setTopic(saved.topic);
        if (saved.selectedHookNote) setSelectedHookNote(saved.selectedHookNote);
        if (saved.manifest) setManifest(saved.manifest);
        if (saved.renderStatus) setRenderStatus(saved.renderStatus);
        if (saved.selectedState) setSelectedState(saved.selectedState);
        if (saved.selectedCats) setSelectedCats(saved.selectedCats);
        if (saved.feedLang) setFeedLang(saved.feedLang);
        if (saved.timeWindow) setTimeWindow(saved.timeWindow);
        if (saved.viralAngle) setViralAngle(saved.viralAngle);
        if (saved.stylePreset) setStylePreset(saved.stylePreset);
        if (saved.customArtDirection)
          setCustomArtDirection(saved.customArtDirection);
        if (Array.isArray(saved.activeCastIds))
          setActiveCastIds(saved.activeCastIds);
        if (typeof saved.freeKeyOnlyMode === "boolean")
          setFreeKeyOnlyMode(saved.freeKeyOnlyMode);
        if (saved.trends) {
          setTrends(saved.trends);
          restoredTrends = true;
        }
      }
      const rawChars = localStorage.getItem(CHARACTERS_STORAGE_KEY);
      if (rawChars) {
        const parsedChars = JSON.parse(rawChars);
        if (Array.isArray(parsedChars) && parsedChars.length > 0) {
          setCharacters(parsedChars);
        }
      }
      const rawProjects = localStorage.getItem(LOCAL_PROJECTS_STORAGE_KEY);
      if (rawProjects) {
        const parsedProjects = JSON.parse(rawProjects);
        if (Array.isArray(parsedProjects)) {
          setLocalManifests(parsedProjects);
        }
      }
    } catch {
      // Ignore corrupt local state
    }

    let activeModel = selectedTextModel;
    const [sRes, mRes, jRes, cRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/models"),
      fetch("/api/jobs"),
      fetch("/api/characters"),
    ]);

    if (sRes.ok) {
      const d = await sRes.json();
      if (d.settings) {
        setSettings(d.settings);
        setFreeKeyOnlyMode(Boolean(d.settings.freeKeyOnlyMode));
        if (d.settings.textModel) {
          activeModel = d.settings.textModel;
          setSelectedTextModel(d.settings.textModel);
        }
        if (d.settings.imageModel) setSelectedImageModel(d.settings.imageModel);
      }
    }
    if (mRes.ok) {
      const md = await mRes.json();
      if (md.textModels?.length) setTextModels(md.textModels);
      if (md.imageModels?.length) setImageModels(md.imageModels);
      setModelSource(md.source || "curated");
    }
    if (jRes.ok) {
      const jd = await jRes.json();
      setR2Configured(Boolean(jd.r2Configured));
      if (jd.jobs) setSavedJobs(jd.jobs);
      if (jd.r2Usage) setR2Usage(jd.r2Usage);
    }
    if (cRes.ok) {
      const cd = await cRes.json();
      if (cd.characters?.length && cd.persistedInR2) {
        setCharacters(cd.characters);
      }
    }
    if (!restoredTrends) {
      await loadTrends(activeModel);
    }
  }

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setAuthed(Boolean(d.authenticated));
        setAuthConfigured(Boolean(d.configured));
        if (d.authenticated) {
          void bootstrapAuthedSession();
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authed && activeTab === "projects") {
      void loadProjectsHistory(false);
    }
  }, [authed, activeTab, loadProjectsHistory]);

  useEffect(() => {
    if (!renderStatus || renderStatus.videoReady) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/status/${renderStatus.jobId}`);
      if (res.ok) {
        setRenderStatus(await res.json());
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [renderStatus]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (res.ok) {
      setAuthed(true);
      setPasscode("");
      await bootstrapAuthedSession();
    } else {
      const data = await res.json();
      setAuthError(data.error || "Authentication failed");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthed(false);
    setTrends(null);
    setManifest(null);
  }

  function handleStylePresetChange(nextPreset: VideoStylePreset) {
    setStylePreset(nextPreset);
    const meta = getStylePreset(nextPreset);
    setCustomArtDirection(meta.defaultDirective);
    if (manifest) {
      setManifest({
        ...manifest,
        stylePreset: nextPreset,
        customArtDirection: meta.defaultDirective,
      });
    }
  }

  function handleToggleFreeKeyOnly(enabled: boolean) {
    setFreeKeyOnlyMode(enabled);
    if (enabled && !isFreeTierModel(selectedTextModel)) {
      setSelectedTextModel(DEFAULT_FREE_TEXT_MODEL);
    }
    showToast(
      enabled
        ? "100% Free Key Guard enabled (free-tier Gemini models locked)."
        : "Billing mode unlocked — paid image and pro models enabled."
    );
  }

  function toggleCategory(catId: string) {
    setSelectedCats((prev) => {
      if (prev.includes(catId)) {
        return prev.length > 1 ? prev.filter((c) => c !== catId) : prev;
      }
      return [...prev, catId];
    });
  }

  function toggleActiveCast(charId: string) {
    setActiveCastIds((prev) =>
      prev.includes(charId)
        ? prev.filter((id) => id !== charId)
        : [...prev, charId]
    );
  }

  async function handleSaveCharacters(nextChars: CharacterProfile[]) {
    setSavingCharacters(true);
    setCharacters(nextChars);
    try {
      localStorage.setItem(CHARACTERS_STORAGE_KEY, JSON.stringify(nextChars));
    } catch {
      // ignore
    }
    try {
      const res = await fetch("/api/characters", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characters: nextChars }),
      });
      if (res.ok) {
        const d = await res.json();
        showToast(
          d.persistedInR2
            ? "Character Bible synced to Cloudflare R2."
            : "Character Bible saved locally."
        );
      }
    } finally {
      setSavingCharacters(false);
    }
  }

  async function handleUploadCharacterRef(file: File, charId: string) {
    setBusyMsg(`Uploading character reference ${file.name} to R2...`);
    setErrorMsg("");
    try {
      const res = await fetch("/api/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: charId,
          filename: file.name,
          contentType: file.type || "image/png",
          kind: "character_ref",
          fileSizeBytes: file.size,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        throw new Error(data.error || "Upload URL failed");
      }
      const putRes = await fetch(data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/png" },
        body: file,
      });
      if (!putRes.ok) throw new Error("R2 direct upload failed");
      const next = characters.map((c) =>
        c.id === charId ? { ...c, refImageKey: data.key } : c
      );
      await handleSaveCharacters(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reference upload error");
    } finally {
      setBusyMsg("");
    }
  }

  async function handleGenerateScript() {
    if (!topic.trim()) return;
    setErrorMsg("");
    setBusyMsg(
      `Generating ${getStylePreset(stylePreset).label} storyboard via ${selectedTextModel}...`
    );
    try {
      const stateLabel =
        INDIAN_STATES.find((s) => s.id === selectedState)?.label || "India";
      const igYtContext = [
        `Region Context: ${stateLabel}`,
        selectedHookNote ? `Hook Idea: ${selectedHookNote}` : "",
        trends
          ? `Formats: ${trends.igYtDemand.viralFormats.join(" | ")}`
          : "",
      ]
        .filter(Boolean)
        .join(". ");

      const assignedCast = characters.filter((c) =>
        activeCastIds.includes(c.id)
      );

      const res = await fetch("/api/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          igYtContext,
          audioMode,
          targetBpm,
          igAudioTitle,
          trackKey: customBgmKey || undefined,
          textModel: selectedTextModel,
          stylePreset,
          customArtDirection,
          characters: assignedCast,
          sceneCountHint,
          freeKeyOnlyMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Script generation error");
      setManifest(data.manifest);
      upsertLocalManifest(data.manifest);
      setSessionApiCalls((c) => c + 1);
      showToast(
        `Storyboard ready (${data.manifest.scenes.length} scenes via ${data.modelUsed}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate script"
      );
    } finally {
      setBusyMsg("");
    }
  }

  async function handleGenerateImagen(sceneId: string, prompt: string) {
    if (!manifest) return;
    setErrorMsg("");
    setBusyMsg(`Generating 9:16 visual for ${sceneId}...`);
    try {
      const res = await fetch("/api/imagen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: manifest.jobId,
          sceneId,
          prompt,
          imageModel: selectedImageModel,
          styleDirective: customArtDirection,
          provider: freeKeyOnlyMode
            ? settings.imageProvider === "hf_free_worker"
              ? "hf_free_worker"
              : "flow_manual_only"
            : settings.imageProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        throw new Error(data.error || "Visual generation error");
      }
      setImagenPreviews((prev) => ({
        ...prev,
        [sceneId]: data.previewDataUrl,
      }));
      const prevUsage = manifest.usage;
      const nextModels = Array.from(
        new Set([...(prevUsage?.imageModelsUsed || []), data.modelUsed].filter(Boolean))
      );
      const nextProviders = Array.from(
        new Set(
          [
            ...(prevUsage?.imageProvidersUsed || []),
            data.providerUsed || settings.imageProvider,
          ].filter(Boolean)
        )
      );
      const nextManifest: ReelManifest = {
        ...manifest,
        assetKeys: {
          ...manifest.assetKeys,
          imagenStills: {
            ...manifest.assetKeys.imagenStills,
            [sceneId]: data.r2Key,
          },
        },
        usage: {
          textModelUsed: prevUsage?.textModelUsed || manifest.settings.textModel,
          imageModelsUsed: nextModels,
          imageProvidersUsed: nextProviders,
          voiceEngineUsed: prevUsage?.voiceEngineUsed,
          videoEngineUsed: prevUsage?.videoEngineUsed || manifest.settings.videoEngine,
          freeTierOnly:
            data.providerUsed === "gemini_paid_api"
              ? false
              : prevUsage?.freeTierOnly ?? manifest.settings.freeKeyOnlyMode,
          scriptCalls: prevUsage?.scriptCalls ?? 1,
          imageApiCalls: (prevUsage?.imageApiCalls ?? 0) + 1,
          flowManualUploads: prevUsage?.flowManualUploads ?? 0,
          renderRuns: prevUsage?.renderRuns ?? 0,
          lastRenderedAt: prevUsage?.lastRenderedAt,
          usedGoogleSearchGrounding: prevUsage?.usedGoogleSearchGrounding ?? false,
        },
      };
      setManifest(nextManifest);
      void saveManifestDraftToR2(nextManifest);
      showToast(`Saved ${sceneId} visual to R2.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Image generation error"
      );
    } finally {
      setBusyMsg("");
    }
  }

  async function handleGenerateAllMissingImages() {
    if (!manifest) return;
    const missing = manifest.scenes.filter(
      (sc) => sc.imagenPrompt && !manifest.assetKeys?.imagenStills?.[sc.id]
    );
    if (missing.length === 0) {
      showToast("All scenes already have visuals staged.");
      return;
    }

    let currentManifest = manifest;
    for (let i = 0; i < missing.length; i++) {
      const sc = missing[i];
      setBusyMsg(
        `Generating visual ${i + 1}/${missing.length} (${sc.id})...`
      );
      const enrichedPrompt = injectCharacterDnaIntoPrompt(
        sc.imagenPrompt!,
        sc.characterIds,
        characters
      );
      const res = await fetch("/api/imagen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: currentManifest.jobId,
          sceneId: sc.id,
          prompt: enrichedPrompt,
          imageModel: selectedImageModel,
          styleDirective: customArtDirection,
          provider: freeKeyOnlyMode
            ? settings.imageProvider === "hf_free_worker"
              ? "hf_free_worker"
              : "flow_manual_only"
            : settings.imageProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        setErrorMsg(data.error || `Failed on ${sc.id}`);
        break;
      }
      setImagenPreviews((prev) => ({
        ...prev,
        [sc.id]: data.previewDataUrl,
      }));
      const prevUsage = currentManifest.usage;
      currentManifest = {
        ...currentManifest,
        assetKeys: {
          ...currentManifest.assetKeys,
          imagenStills: {
            ...currentManifest.assetKeys.imagenStills,
            [sc.id]: data.r2Key,
          },
        },
        usage: {
          textModelUsed:
            prevUsage?.textModelUsed || currentManifest.settings.textModel,
          imageModelsUsed: Array.from(
            new Set(
              [...(prevUsage?.imageModelsUsed || []), data.modelUsed].filter(
                Boolean
              )
            )
          ),
          imageProvidersUsed: Array.from(
            new Set(
              [
                ...(prevUsage?.imageProvidersUsed || []),
                data.providerUsed || settings.imageProvider,
              ].filter(Boolean)
            )
          ),
          voiceEngineUsed: prevUsage?.voiceEngineUsed,
          videoEngineUsed:
            prevUsage?.videoEngineUsed || currentManifest.settings.videoEngine,
          freeTierOnly:
            data.providerUsed === "gemini_paid_api"
              ? false
              : prevUsage?.freeTierOnly ??
                currentManifest.settings.freeKeyOnlyMode,
          scriptCalls: prevUsage?.scriptCalls ?? 1,
          imageApiCalls: (prevUsage?.imageApiCalls ?? 0) + 1,
          flowManualUploads: prevUsage?.flowManualUploads ?? 0,
          renderRuns: prevUsage?.renderRuns ?? 0,
          lastRenderedAt: prevUsage?.lastRenderedAt,
          usedGoogleSearchGrounding:
            prevUsage?.usedGoogleSearchGrounding ?? false,
        },
      };
      setManifest(currentManifest);
    }
    setBusyMsg("");
    await saveManifestDraftToR2(currentManifest);
  }

  async function handleUploadToR2(
    file: File,
    kind: "flow_clip" | "flow_image" | "custom_bgm",
    sceneId?: string
  ) {
    const jobId = manifest?.jobId || `draft_${Date.now()}`;
    setBusyMsg(`Uploading ${file.name} to Cloudflare R2...`);
    setErrorMsg("");
    try {
      const res = await fetch("/api/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          filename: file.name,
          contentType: file.type || "application/octet-stream",
          kind,
          fileSizeBytes: file.size,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        throw new Error(data.error || "Upload URL failed");
      }
      const putRes = await fetch(data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!putRes.ok) throw new Error("R2 direct upload failed");

      if (kind === "custom_bgm") {
        setCustomBgmKey(data.key);
        if (manifest) {
          const nextManifest: ReelManifest = {
            ...manifest,
            audio: {
              ...manifest.audio,
              mode: "custom_r2_mp3",
              trackKey: data.key,
            },
          };
          setManifest(nextManifest);
          void saveManifestDraftToR2(nextManifest);
        }
        showToast(`Uploaded audio track ${file.name} to R2.`);
      } else if (kind === "flow_image" && sceneId && manifest) {
        const localUrl = URL.createObjectURL(file);
        setImagenPreviews((prev) => ({ ...prev, [sceneId]: localUrl }));
        const prevUsage = manifest.usage;
        const nextManifest: ReelManifest = {
          ...manifest,
          assetKeys: {
            ...manifest.assetKeys,
            imagenStills: {
              ...manifest.assetKeys.imagenStills,
              [sceneId]: data.key,
            },
          },
          usage: {
            textModelUsed: prevUsage?.textModelUsed || manifest.settings.textModel,
            imageModelsUsed: prevUsage?.imageModelsUsed || [],
            imageProvidersUsed: Array.from(
              new Set([
                ...(prevUsage?.imageProvidersUsed || []),
                "flow_manual_only",
              ])
            ),
            voiceEngineUsed: prevUsage?.voiceEngineUsed,
            videoEngineUsed:
              prevUsage?.videoEngineUsed || manifest.settings.videoEngine,
            freeTierOnly:
              prevUsage?.freeTierOnly ?? manifest.settings.freeKeyOnlyMode,
            scriptCalls: prevUsage?.scriptCalls ?? 1,
            imageApiCalls: prevUsage?.imageApiCalls ?? 0,
            flowManualUploads: (prevUsage?.flowManualUploads ?? 0) + 1,
            renderRuns: prevUsage?.renderRuns ?? 0,
            lastRenderedAt: prevUsage?.lastRenderedAt,
            usedGoogleSearchGrounding:
              prevUsage?.usedGoogleSearchGrounding ?? false,
          },
        };
        setManifest(nextManifest);
        void saveManifestDraftToR2(nextManifest);
        showToast(`Staged ${file.name} for ${sceneId}.`);
      } else if (kind === "flow_clip" && sceneId && manifest) {
        const prevUsage = manifest.usage;
        const nextManifest: ReelManifest = {
          ...manifest,
          assetKeys: {
            ...manifest.assetKeys,
            flowClips: {
              ...manifest.assetKeys.flowClips,
              [sceneId]: data.key,
            },
          },
          usage: {
            textModelUsed: prevUsage?.textModelUsed || manifest.settings.textModel,
            imageModelsUsed: prevUsage?.imageModelsUsed || [],
            imageProvidersUsed: Array.from(
              new Set([
                ...(prevUsage?.imageProvidersUsed || []),
                "flow_manual_only",
              ])
            ),
            voiceEngineUsed: prevUsage?.voiceEngineUsed,
            videoEngineUsed:
              prevUsage?.videoEngineUsed || manifest.settings.videoEngine,
            freeTierOnly:
              prevUsage?.freeTierOnly ?? manifest.settings.freeKeyOnlyMode,
            scriptCalls: prevUsage?.scriptCalls ?? 1,
            imageApiCalls: prevUsage?.imageApiCalls ?? 0,
            flowManualUploads: (prevUsage?.flowManualUploads ?? 0) + 1,
            renderRuns: prevUsage?.renderRuns ?? 0,
            lastRenderedAt: prevUsage?.lastRenderedAt,
            usedGoogleSearchGrounding:
              prevUsage?.usedGoogleSearchGrounding ?? false,
          },
        };
        setManifest(nextManifest);
        void saveManifestDraftToR2(nextManifest);
        showToast(`Staged Flow video ${file.name} for ${sceneId}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload error");
    } finally {
      setBusyMsg("");
    }
  }

  async function handleDispatchRender() {
    if (!manifest) return;
    setErrorMsg("");
    setBusyMsg("Dispatching manifest to Cloud Render Worker...");
    try {
      const res = await fetch("/api/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...manifest, settings }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        throw new Error(data.error || "Dispatch failed");
      }
      if (data.manifest) {
        setManifest(data.manifest);
        upsertLocalManifest(data.manifest);
      }
      setRenderStatus({
        jobId: data.jobId,
        stage: "queued",
        progress: 10,
        message: `Dispatched to ${data.dispatchedTo.join(" + ")}`,
        downloadUrl: null,
        videoReady: false,
      });
      showToast("Dispatched to cloud render worker.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Dispatch failed");
    } finally {
      setBusyMsg("");
    }
  }

  function handleOpenStoryFromDiscovery(
    story: FilteredStory,
    preset?: VideoStylePreset
  ) {
    setTopic(story.title);
    setSelectedHookNote(story.hookIdea || "");
    if (preset) {
      handleStylePresetChange(preset);
    }
    setActiveTab("director");
    showToast("Loaded story into Director Studio.");
  }

  if (authed === null) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-[#a1a7b3] text-sm">
        Verifying studio session...
      </div>
    );
  }

  if (!authed) {
    return (
      <PasscodeGate
        title="Reel Factory Studio"
        subtitle="Enter your studio access passcode to browse regional feeds and produce videos."
        buttonLabel="Unlock Studio"
        passcode={passcode}
        onPasscodeChange={setPasscode}
        onSubmit={handleLogin}
        authConfigured={authConfigured}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-[#f3f4f6] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-[54px] px-5 bg-panel/95 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveTab("director")}
          className="font-display font-extrabold text-[15px] tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Reel Factory
        </button>

        <nav className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              ["discovery", "Discover"],
              ["director", "Director"],
              ["projects", "Projects"],
              ["characters", "Characters"],
              ["freeapi", "Free API"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`h-[54px] text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? "border-tungsten text-white font-semibold"
                  : "border-transparent text-[#a1a7b3] hover:text-white font-medium"
              }`}
            >
              {label}
            </button>
          ))}
          <Link
            href="/admin"
            className="h-[54px] flex items-center text-[13px] font-medium text-[#a1a7b3] hover:text-white border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0"
          >
            Settings
          </Link>
        </nav>

        <div className="shrink-0">
          {activeTab === "director" ? (
            <button
              type="button"
              onClick={handleDispatchRender}
              disabled={!manifest || Boolean(busyMsg)}
              className="px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Dispatch Render
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab("director")}
              className="px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors whitespace-nowrap shrink-0"
            >
              Open Director
            </button>
          )}
        </div>
      </header>

      {/* Contextual Workspace Utility Bar */}
      <div className="px-5 py-2 bg-canvas border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 text-xs text-[#a1a7b3]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>
            Engine:{" "}
            <strong className="text-white font-semibold">
              {settings.videoEngine}
            </strong>
          </span>
          <span className="text-white/15">/</span>
          <span>
            Voice:{" "}
            <strong className="text-white font-semibold">
              {settings.voiceProfile === "hindi_kokoro"
                ? `Hindi (${settings.kokoroHindiVoice})`
                : `Kannada (${settings.kannadaEngine})`}
            </strong>
          </span>
          <span className="text-white/15">/</span>
          <span>
            Grade:{" "}
            <strong className="text-white font-semibold">
              {settings.cinematic.lutPreset}
            </strong>{" "}
            ·{" "}
            <span className="font-mono tabular-nums">
              {settings.cinematic.targetFps}fps
            </span>
          </span>
          {r2Configured && r2Usage && (
            <>
              <span className="text-white/15">/</span>
              <button
                type="button"
                onClick={() => setActiveTab("projects")}
                className={`font-mono tabular-nums transition-colors ${
                  r2Usage.guardStatus === "blocked"
                    ? "text-red-400 font-semibold"
                    : r2Usage.guardStatus === "warning"
                    ? "text-tungsten font-semibold"
                    : "text-[#a1a7b3] hover:text-white"
                }`}
              >
                R2: {formatBytes(r2Usage.totalBytes)} / 10 GB (
                {r2Usage.percentUsed.toFixed(1)}%)
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {savedJobs.length > 0 && (
            <select
              value=""
              onChange={(e) => void loadSavedJobFromR2(e.target.value)}
              className="rounded-md bg-panel border border-white/15 px-2.5 py-1 text-[11.5px] text-emerald-400 max-w-[220px] focus:outline-none focus:border-tungsten"
            >
              <option value="">
                Quick Restore Draft ({savedJobs.length})...
              </option>
              {savedJobs.map((j) => (
                <option key={j.jobId} value={j.jobId}>
                  {j.topicTitle.slice(0, 36)} ({j.sceneCount}sc)
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-xs text-[#a1a7b3] hover:text-white transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Inline Feedback Banners */}
      {errorMsg && (
        <div className="mx-5 mt-3 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center justify-between gap-4">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg("")}
            className="text-red-200 hover:text-white text-[11px] font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}
      {busyMsg && (
        <div className="mx-5 mt-3 rounded-md border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{busyMsg}</span>
        </div>
      )}

      {/* Active View */}
      <main className="flex-1">
        {activeTab === "director" && (
          <DirectorWorkspace
            settings={settings}
            stylePreset={stylePreset}
            onStylePresetChange={handleStylePresetChange}
            customArtDirection={customArtDirection}
            onCustomArtDirectionChange={setCustomArtDirection}
            sceneCountHint={sceneCountHint}
            onSceneCountHintChange={setSceneCountHint}
            freeKeyOnlyMode={freeKeyOnlyMode}
            onToggleFreeKeyOnly={handleToggleFreeKeyOnly}
            characters={characters}
            activeCastIds={activeCastIds}
            onToggleActiveCast={toggleActiveCast}
            onGoToCharacters={() => setActiveTab("characters")}
            onGoToDiscovery={() => setActiveTab("discovery")}
            topic={topic}
            onTopicChange={setTopic}
            textModels={textModels}
            imageModels={imageModels}
            selectedTextModel={selectedTextModel}
            onSelectTextModel={setSelectedTextModel}
            selectedImageModel={selectedImageModel}
            onSelectImageModel={setSelectedImageModel}
            modelSource={modelSource}
            audioMode={audioMode}
            onAudioModeChange={setAudioMode}
            targetBpm={targetBpm}
            onTargetBpmChange={setTargetBpm}
            igAudioTitle={igAudioTitle}
            onIgAudioTitleChange={setIgAudioTitle}
            manifest={manifest}
            onUpdateManifest={(next, saveDraft) => {
              setManifest(next);
              if (saveDraft) void saveManifestDraftToR2(next);
            }}
            imagenPreviews={imagenPreviews}
            busyMsg={busyMsg}
            onGenerateScript={() => void handleGenerateScript()}
            onGenerateImagen={(sceneId, prompt) =>
              void handleGenerateImagen(sceneId, prompt)
            }
            onGenerateAllMissingImages={() =>
              void handleGenerateAllMissingImages()
            }
            onUploadToR2={(file, kind, sceneId) =>
              void handleUploadToR2(file, kind, sceneId)
            }
            onDispatchRender={() => void handleDispatchRender()}
            renderStatus={renderStatus}
            onCopyFeedback={showToast}
          />
        )}

        {activeTab === "discovery" && (
          <DiscoveryDesk
            selectedState={selectedState}
            onStateChange={setSelectedState}
            selectedCats={selectedCats}
            onToggleCat={toggleCategory}
            feedLang={feedLang}
            onFeedLangChange={setFeedLang}
            timeWindow={timeWindow}
            onTimeWindowChange={setTimeWindow}
            viralAngle={viralAngle}
            onViralAngleChange={setViralAngle}
            keyword={keyword}
            onKeywordChange={setKeyword}
            useAiRank={useAiRank}
            onUseAiRankChange={setUseAiRank}
            loadingTrends={loadingTrends}
            onApplyFilters={() => void loadTrends(undefined, true)}
            trends={trends}
            onOpenStory={handleOpenStoryFromDiscovery}
            onStartOriginalStory={() => setActiveTab("director")}
          />
        )}

        {activeTab === "projects" && (
          <ProjectsHistoryView
            projects={(() => {
              const r2Ids = new Set(r2Projects.map((p) => p.jobId));
              const localOnly = localManifests
                .filter((m) => !r2Ids.has(m.jobId))
                .map((m) => buildLocalProjectHistoryItem(m, renderStatus));
              if (
                manifest &&
                !r2Ids.has(manifest.jobId) &&
                !localOnly.some((p) => p.jobId === manifest.jobId)
              ) {
                localOnly.unshift(
                  buildLocalProjectHistoryItem(manifest, renderStatus)
                );
              }
              return [...r2Projects, ...localOnly].sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt)
              );
            })()}
            r2Usage={r2Usage}
            r2Configured={r2Configured}
            loading={loadingProjects}
            activeJobId={manifest?.jobId}
            onRefresh={(force) => void loadProjectsHistory(force)}
            onOpenProject={(id) => void loadSavedJobFromR2(id)}
            onDeleteProject={handleDeleteProject}
            onPruneMp4={handlePruneMp4}
            onClearTrendsCache={handleClearTrendsCache}
            onPruneOldestMp4s={handlePruneOldestMp4s}
            onCreateNew={() => setActiveTab("director")}
          />
        )}

        {activeTab === "characters" && (
          <CharacterStyleLab
            characters={characters}
            onSaveCharacters={handleSaveCharacters}
            onUploadCharacterRef={handleUploadCharacterRef}
            savingCharacters={savingCharacters}
            onSelectStyleForDirector={(preset, loadSample) => {
              handleStylePresetChange(preset);
              if (loadSample) {
                setTopic(getStylePreset(preset).sampleTopic);
              }
              setActiveTab("director");
            }}
          />
        )}

        {activeTab === "freeapi" && (
          <FreeApiGuide
            freeKeyOnlyMode={freeKeyOnlyMode}
            onEnableFreeMode={() => {
              handleToggleFreeKeyOnly(true);
              setActiveTab("director");
            }}
            sessionApiCalls={sessionApiCalls}
          />
        )}
      </main>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-elevated border border-tungsten/50 px-4 py-2.5 text-xs text-white shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
