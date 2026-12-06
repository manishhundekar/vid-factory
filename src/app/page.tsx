"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, LogOut, Plus, Settings } from "lucide-react";
import { DirectorWorkspace } from "@/components/studio/DirectorWorkspace";
import {
  DiscoverMode,
  DiscoveryDesk,
  FilteredStory,
  TrendsResponse,
} from "@/components/studio/DiscoveryDesk";
import { NewProjectModal } from "@/components/studio/NewProjectModal";
import { PasscodeGate } from "@/components/studio/PasscodeGate";
import { ProjectsHistoryView } from "@/components/studio/ProjectsHistoryView";
import { RealMediaItem } from "@/components/studio/RealMediaPicker";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import {
  CharacterProfile,
  DEFAULT_CHARACTERS,
  getStylePreset,
  injectCharacterDnaIntoPrompt,
  ProductionMode,
  VideoStylePreset,
} from "@/lib/creativeCatalog";
import {
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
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

type StudioView = "projects" | "discovery" | "director";

export default function StudioPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [localMode, setLocalMode] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");

  // Home page is ALWAYS Projects first
  const [activeView, setActiveView] = useState<StudioView>("projects");
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);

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

  // Creative State
  const [productionMode, setProductionMode] =
    useState<ProductionMode>("cinematic_world");
  const [stylePreset, setStylePreset] = useState<VideoStylePreset>("cinema");
  const [customArtDirection, setCustomArtDirection] = useState(
    getStylePreset("cinema").defaultDirective
  );
  const [sceneCountHint, setSceneCountHint] = useState<
    "quick" | "auto" | "story"
  >("auto");
  const [characters, setCharacters] =
    useState<CharacterProfile[]>(DEFAULT_CHARACTERS);
  const [activeCastIds, setActiveCastIds] = useState<string[]>([]);

  // Discovery Filters
  const [discoverMode, setDiscoverMode] = useState<DiscoverMode>("top_trends");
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

  // Projects History & R2 Free-Tier Guardrail State
  const [r2Projects, setR2Projects] = useState<ProjectHistoryItem[]>([]);
  const [localManifests, setLocalManifests] = useState<ReelManifest[]>([]);
  const [r2Usage, setR2Usage] = useState<R2UsageClientSummary | null>(null);
  const [r2Configured, setR2Configured] = useState(false);
  const [localRenderEnabled, setLocalRenderEnabled] = useState(false);
  const [serverSynced, setServerSynced] = useState(false);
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
  const [videoPreviews, setVideoPreviews] = useState<Record<string, string>>(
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

  const freeKeyOnlyMode = settings.freeKeyOnlyMode;

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? "" : prev));
    }, 3000);
  }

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

  const loadProjectsHistory = useCallback(
    async (forceRefresh = false, showSyncToast = false) => {
      setLoadingProjects(true);
      try {
        const url = `/api/jobs?details=1${forceRefresh ? "&refresh=1" : ""}`;
        const res = await fetch(url, { cache: "no-store" });
        if (res.status === 401) {
          setAuthed(false);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          const hasRemoteOrLocalStore = Boolean(
            data.r2Configured || data.localRenderEnabled
          );
          setR2Configured(Boolean(data.r2Configured));
          if (typeof data.localRenderEnabled === "boolean") {
            setLocalRenderEnabled(data.localRenderEnabled);
          }
          const serverProjects: ProjectHistoryItem[] = Array.isArray(
            data.projects
          )
            ? data.projects
            : [];
          setR2Projects(serverProjects);
          if (data.r2Usage) setR2Usage(data.r2Usage);

          if (hasRemoteOrLocalStore) {
            setServerSynced(true);
            const serverIds = new Set(serverProjects.map((p) => p.jobId));
            // Prune deleted projects from localStorage so cross-device deletions never resurrect
            setLocalManifests((prev) => {
              const pruned = prev.filter((m) => serverIds.has(m.jobId));
              try {
                localStorage.setItem(
                  LOCAL_PROJECTS_STORAGE_KEY,
                  JSON.stringify(pruned)
                );
              } catch {
                // ignore
              }
              return pruned;
            });
            setManifest((curr) => {
              if (curr && !serverIds.has(curr.jobId)) {
                setImagenPreviews({});
                setVideoPreviews({});
                setRenderStatus(null);
                return null;
              }
              return curr;
            });
          }

          if (showSyncToast) {
            showToast(
              `Synced ${serverProjects.length} ${
                serverProjects.length === 1 ? "project" : "projects"
              } from storage.`
            );
          }
        }
      } catch {
        // Non-blocking
      } finally {
        setLoadingProjects(false);
      }
    },
    []
  );

  const loadTrends = useCallback(
    async (
      overrideModel?: string,
      forceRefresh = false,
      overrideMode?: DiscoverMode
    ) => {
      setLoadingTrends(true);
      setErrorMsg("");
      try {
        const activeMode = overrideMode || discoverMode;
        const params = new URLSearchParams({
          mode: activeMode,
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
          throw new Error(d.error || "Failed to load live trends");
        }
        setTrends(await res.json());
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load live trends"
        );
      } finally {
        setLoadingTrends(false);
      }
    },
    [
      discoverMode,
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
          productionMode,
          customArtDirection,
          activeCastIds,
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
    productionMode,
    customArtDirection,
    activeCastIds,
  ]);

  async function saveManifestDraftToR2(nextManifest: ReelManifest) {
    upsertLocalManifest(nextManifest);
    try {
      await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextManifest),
      });
    } catch {
      // Non-blocking R2 draft save
    }
  }

  function hydrateMediaPreviewsFromManifest(m: ReelManifest) {
    const imgs: Record<string, string> = {};
    const vids: Record<string, string> = {};
    for (const [sceneId, key] of Object.entries(m.assetKeys?.imagenStills || {})) {
      if (key) imgs[sceneId] = `/api/asset?key=${encodeURIComponent(key)}`;
    }
    for (const [sceneId, key] of Object.entries(m.assetKeys?.flowClips || {})) {
      if (key) vids[sceneId] = `/api/asset?key=${encodeURIComponent(key)}`;
    }
    setImagenPreviews(imgs);
    setVideoPreviews(vids);
  }

  async function loadSavedJobFromR2(jobId: string) {
    if (!jobId) return;
    const localMatch = localManifests.find((m) => m.jobId === jobId);
    if (!r2Configured && !localRenderEnabled && localMatch) {
      setManifest(localMatch);
      hydrateMediaPreviewsFromManifest(localMatch);
      setTopic(localMatch.topicTitle || "");
      if (localMatch.stylePreset) setStylePreset(localMatch.stylePreset);
      if (localMatch.customArtDirection) {
        setCustomArtDirection(localMatch.customArtDirection);
      }
      setActiveView("director");
      showToast("Opened project from local cache (0 tokens).");
      return;
    }

    setBusyMsg(`Opening project ${jobId} (0 tokens)...`);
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
        hydrateMediaPreviewsFromManifest(restoredManifest);
        setTopic(restoredManifest.topicTitle || "");
        if (restoredManifest.stylePreset) {
          setStylePreset(restoredManifest.stylePreset);
        }
        if (restoredManifest.productionMode) {
          setProductionMode(restoredManifest.productionMode);
        }
        if (restoredManifest.customArtDirection) {
          setCustomArtDirection(restoredManifest.customArtDirection);
        }
        setActiveView("director");
        showToast("Opened project from cache (0 tokens).");
      } else {
        setErrorMsg(`Manifest for ${jobId} was not found.`);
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
    setLocalManifests((prev) => {
      const next = prev.filter((m) => m.jobId !== jobId);
      try {
        localStorage.setItem(LOCAL_PROJECTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (manifest?.jobId === jobId) {
      setManifest(null);
      setImagenPreviews({});
      setVideoPreviews({});
      setRenderStatus(null);
    }

    if (storageSource === "local" && !r2Configured && !localRenderEnabled) {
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
      setErrorMsg(data.error || "Failed to delete project.");
      return;
    }
    if (data.r2Usage) setR2Usage(data.r2Usage);
    setR2Projects((prev) => prev.filter((p) => p.jobId !== jobId));
    showToast(
      data.freedBytes
        ? `Deleted project · Reclaimed ${formatBytes(data.freedBytes)}.`
        : `Deleted project ${jobId}.`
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
      `Pruned MP4 (${formatBytes(data.freedBytes || 0)} freed) — draft kept reusable.`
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
      setErrorMsg(data.error || "Failed to clear cache.");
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
      )} freed).`
    );
    await loadProjectsHistory(true);
  }

  async function bootstrapAuthedSession() {
    try {
      const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.topic) setTopic(saved.topic);
        if (saved.selectedHookNote) setSelectedHookNote(saved.selectedHookNote);
        if (saved.manifest) {
          setManifest(saved.manifest);
          hydrateMediaPreviewsFromManifest(saved.manifest);
        }
        if (saved.renderStatus) {
          const st = saved.renderStatus;
          setRenderStatus({
            ...st,
            downloadUrl:
              st.videoReady && st.jobId
                ? `/api/video/${encodeURIComponent(st.jobId)}`
                : st.downloadUrl,
          });
        }
        if (saved.selectedState) setSelectedState(saved.selectedState);
        if (saved.selectedCats) setSelectedCats(saved.selectedCats);
        if (saved.feedLang) setFeedLang(saved.feedLang);
        if (saved.timeWindow) setTimeWindow(saved.timeWindow);
        if (saved.viralAngle) setViralAngle(saved.viralAngle);
        if (saved.stylePreset) setStylePreset(saved.stylePreset);
        if (saved.productionMode) setProductionMode(saved.productionMode);
        if (saved.customArtDirection) {
          setCustomArtDirection(saved.customArtDirection);
        }
        if (Array.isArray(saved.activeCastIds)) {
          setActiveCastIds(saved.activeCastIds);
        }
        if (saved.trends) setTrends(saved.trends);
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

    const [sRes, mRes, cRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/models"),
      fetch("/api/characters"),
    ]);

    if (sRes.ok) {
      const d = await sRes.json();
      if (typeof d.localRenderEnabled === "boolean") {
        setLocalRenderEnabled(d.localRenderEnabled);
      }
      if (d.settings) {
        setSettings(d.settings);
        if (d.settings.textModel) setSelectedTextModel(d.settings.textModel);
        if (d.settings.imageModel) setSelectedImageModel(d.settings.imageModel);
        if (d.settings.defaultStylePreset) {
          setStylePreset(d.settings.defaultStylePreset);
          setCustomArtDirection(
            getStylePreset(d.settings.defaultStylePreset).defaultDirective
          );
        }
      }
    }
    if (mRes.ok) {
      const md = await mRes.json();
      if (md.textModels?.length) setTextModels(md.textModels);
      if (md.imageModels?.length) setImageModels(md.imageModels);
      setModelSource(md.source || "curated");
    }
    if (cRes.ok) {
      const cd = await cRes.json();
      if (cd.characters?.length && (cd.persistedInR2 || cd.persistedLocally)) {
        setCharacters(cd.characters);
      }
    }

    // Force fresh fetch on page load/refresh so projects deleted on another device disappear immediately
    await loadProjectsHistory(true);
  }

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setAuthed(Boolean(d.authenticated));
        setAuthConfigured(Boolean(d.configured));
        if (d.localMode) {
          setLocalMode(true);
          setLocalRenderEnabled(true);
        }
        if (d.authenticated) {
          void bootstrapAuthedSession();
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll active render inside Director
  useEffect(() => {
    if (!renderStatus || renderStatus.videoReady || renderStatus.stage === "failed") {
      return;
    }
    const timer = setInterval(async () => {
      const res = await fetch(`/api/status/${renderStatus.jobId}`);
      if (res.ok) {
        const nextStatus = await res.json();
        setRenderStatus(nextStatus);
        if (nextStatus.videoReady) {
          void loadProjectsHistory(true);
        }
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [renderStatus, loadProjectsHistory]);

  // Authoritative project list: when R2 or LOCAL_RENDER is active, never resurrect deleted items from localStorage
  const allProjects = useMemo(() => {
    if ((r2Configured || localRenderEnabled) && serverSynced) {
      return [...r2Projects].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    }
    const r2Ids = new Set(r2Projects.map((p) => p.jobId));
    const localOnly = localManifests
      .filter((m) => !r2Ids.has(m.jobId))
      .map((m) => buildLocalProjectHistoryItem(m, renderStatus));
    if (
      manifest &&
      !r2Ids.has(manifest.jobId) &&
      !localOnly.some((p) => p.jobId === manifest.jobId)
    ) {
      localOnly.unshift(buildLocalProjectHistoryItem(manifest, renderStatus));
    }
    return [...r2Projects, ...localOnly].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [
    r2Configured,
    localRenderEnabled,
    serverSynced,
    r2Projects,
    localManifests,
    manifest,
    renderStatus,
  ]);

  // Live polling on Projects home page whenever any project is actively generating
  const hasActiveGeneratingProjects = useMemo(
    () =>
      allProjects.some(
        (p) => p.status === "queued" || p.status === "rendering"
      ),
    [allProjects]
  );

  useEffect(() => {
    if (!authed || activeView !== "projects" || !hasActiveGeneratingProjects) {
      return;
    }
    const timer = setInterval(() => {
      void loadProjectsHistory(true);
    }, 5500);
    return () => clearInterval(timer);
  }, [authed, activeView, hasActiveGeneratingProjects, loadProjectsHistory]);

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
    setActiveView("projects");
  }

  function startBlankProject(preset?: VideoStylePreset) {
    const targetPreset = preset || settings.defaultStylePreset || "cinema";
    setTopic("");
    setSelectedHookNote("");
    setManifest(null);
    setImagenPreviews({});
    setVideoPreviews({});
    setRenderStatus(null);
    setProductionMode("cinematic_world");
    setStylePreset(targetPreset);
    setCustomArtDirection(getStylePreset(targetPreset).defaultDirective);
    setNewProjectModalOpen(false);
    setActiveView("director");
  }

  function handleChooseDiscover() {
    setNewProjectModalOpen(false);
    setActiveView("discovery");
    if (!trends || trends.mode !== discoverMode) {
      void loadTrends(selectedTextModel, false, discoverMode);
    }
  }

  function handleDiscoverModeChange(nextMode: DiscoverMode) {
    setDiscoverMode(nextMode);
    void loadTrends(selectedTextModel, false, nextMode);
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

  function handleUpdateSettings(patch: Partial<AdminSettings>) {
    const nextSettings: AdminSettings = { ...settings, ...patch };
    setSettings(nextSettings);
    if (manifest) {
      setManifest({
        ...manifest,
        settings: nextSettings,
      });
    }
    // Persist engine / voice / language updates to server in background
    void fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nextSettings),
    }).catch(() => {
      // Non-blocking
    });
  }

  async function handleCreateCharacter(input: {
    name: string;
    style: CharacterProfile["style"];
    dna: string;
  }) {
    const palette = ["#0e7490", "#d97706", "#be123c", "#15803d", "#4338ca"];
    const newChar: CharacterProfile = {
      id: `char_${Date.now().toString(36)}`,
      name: input.name,
      style: input.style,
      dna: input.dna,
      voiceHint:
        settings.voiceProfile === "english_kokoro"
          ? `English (${settings.kokoroEnglishVoice || "am_adam"})`
          : settings.voiceProfile === "kannada_indic"
          ? "Kannada Indic"
          : `Hindi (${settings.kokoroHindiVoice})`,
      accentColor: palette[characters.length % palette.length],
      createdAt: new Date().toISOString(),
    };
    const nextChars = [...characters, newChar];
    setCharacters(nextChars);
    setActiveCastIds((prev) => Array.from(new Set([...prev, newChar.id])));
    try {
      localStorage.setItem(CHARACTERS_STORAGE_KEY, JSON.stringify(nextChars));
    } catch {
      // ignore
    }
    try {
      await fetch("/api/characters", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characters: nextChars }),
      });
    } catch {
      // ignore
    }
    showToast(`Pre-built character "${newChar.name}" saved & locked to cast.`);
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
          voiceProfile: settings.voiceProfile,
          productionMode,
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
      setImagenPreviews({});
      setVideoPreviews({});
      upsertLocalManifest(data.manifest);
      void loadProjectsHistory(true);
      showToast(
        data.liveFactsUsed > 0
          ? `Storyboard ready (${data.manifest.scenes.length} scenes · ${data.liveFactsUsed} live news facts verified via ${data.modelUsed}).`
          : `Storyboard ready (${data.manifest.scenes.length} scenes via ${data.modelUsed}).`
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
            prevUsage?.videoEngineUsed || manifest.settings.videoEngine,
          freeTierOnly:
            data.providerUsed === "gemini_paid_api"
              ? false
              : prevUsage?.freeTierOnly ?? manifest.settings.freeKeyOnlyMode,
          scriptCalls: prevUsage?.scriptCalls ?? 1,
          imageApiCalls: (prevUsage?.imageApiCalls ?? 0) + 1,
          flowManualUploads: prevUsage?.flowManualUploads ?? 0,
          renderRuns: prevUsage?.renderRuns ?? 0,
          lastRenderedAt: prevUsage?.lastRenderedAt,
          usedGoogleSearchGrounding:
            prevUsage?.usedGoogleSearchGrounding ?? false,
        },
      };
      setManifest(nextManifest);
      void saveManifestDraftToR2(nextManifest);
      showToast(
        localRenderEnabled
          ? `Saved ${sceneId} visual locally.`
          : `Saved ${sceneId} visual to R2.`
      );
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
      setBusyMsg(`Generating visual ${i + 1}/${missing.length} (${sc.id})...`);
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
    setBusyMsg(`Uploading ${file.name}...`);
    setErrorMsg("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("jobId", jobId);
      formData.append("kind", kind);
      if (sceneId) formData.append("sceneId", sceneId);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        throw new Error(data.error || "Upload failed");
      }

      const previewUrl =
        data.previewUrl || `/api/asset?key=${encodeURIComponent(data.key)}`;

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
        showToast(`Uploaded audio track ${file.name}.`);
      } else if (kind === "flow_image" && sceneId && manifest) {
        setImagenPreviews((prev) => ({ ...prev, [sceneId]: previewUrl }));
        const prevUsage = manifest.usage;
        const nextManifest: ReelManifest = {
          ...manifest,
          scenes: manifest.scenes.map((sc) =>
            sc.id === sceneId ? { ...sc, mediaKind: "photo" } : sc
          ),
          assetKeys: {
            ...manifest.assetKeys,
            imagenStills: {
              ...manifest.assetKeys.imagenStills,
              [sceneId]: data.key,
            },
          },
          usage: {
            textModelUsed:
              prevUsage?.textModelUsed || manifest.settings.textModel,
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
        showToast(`Staged photo ${file.name} for ${sceneId}.`);
      } else if (kind === "flow_clip" && sceneId && manifest) {
        setVideoPreviews((prev) => ({ ...prev, [sceneId]: previewUrl }));
        const prevUsage = manifest.usage;
        const nextManifest: ReelManifest = {
          ...manifest,
          scenes: manifest.scenes.map((sc) =>
            sc.id === sceneId ? { ...sc, mediaKind: "video" } : sc
          ),
          assetKeys: {
            ...manifest.assetKeys,
            flowClips: {
              ...manifest.assetKeys.flowClips,
              [sceneId]: data.key,
            },
          },
          usage: {
            textModelUsed:
              prevUsage?.textModelUsed || manifest.settings.textModel,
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
        showToast(`Staged video ${file.name} for ${sceneId}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload error");
    } finally {
      setBusyMsg("");
    }
  }

  async function handleStageRealMedia(sceneId: string, item: RealMediaItem) {
    if (!manifest) return;
    setErrorMsg("");
    setBusyMsg(`Staging real ${item.kind} (${item.credit})...`);
    try {
      const res = await fetch("/api/news-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: manifest.jobId,
          sceneId,
          mediaUrl: item.mediaUrl,
          kind: item.kind,
          credit: item.credit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.r2Usage) setR2Usage(data.r2Usage);
        throw new Error(data.error || "Failed to stage real media");
      }

      const previewUrl =
        data.previewUrl || `/api/asset?key=${encodeURIComponent(data.key)}`;

      if (item.kind === "photo") {
        setImagenPreviews((prev) => ({ ...prev, [sceneId]: previewUrl }));
      } else {
        setVideoPreviews((prev) => ({ ...prev, [sceneId]: previewUrl }));
      }

      const prevUsage = manifest.usage;
      const nextManifest: ReelManifest = {
        ...manifest,
        scenes: manifest.scenes.map((sc) =>
          sc.id === sceneId
            ? {
                ...sc,
                mediaKind: item.kind,
                mediaSourceCredit: data.credit || item.credit,
                mediaSourceUrl: item.mediaUrl,
              }
            : sc
        ),
        assetKeys: {
          ...manifest.assetKeys,
          imagenStills:
            item.kind === "photo"
              ? {
                  ...manifest.assetKeys.imagenStills,
                  [sceneId]: data.key,
                }
              : manifest.assetKeys.imagenStills,
          flowClips:
            item.kind === "video"
              ? {
                  ...manifest.assetKeys.flowClips,
                  [sceneId]: data.key,
                }
              : manifest.assetKeys.flowClips,
        },
        usage: {
          textModelUsed:
            prevUsage?.textModelUsed || manifest.settings.textModel,
          imageModelsUsed: prevUsage?.imageModelsUsed || [],
          imageProvidersUsed: Array.from(
            new Set([
              ...(prevUsage?.imageProvidersUsed || []),
              "real_news_media",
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
      showToast(`Staged real ${item.kind} · Credit: ${data.credit || item.credit}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to stage real media"
      );
    } finally {
      setBusyMsg("");
    }
  }

  async function handleDispatchRender() {
    if (!manifest) return;
    setErrorMsg("");
    setBusyMsg(
      localRenderEnabled
        ? "Launching Local Machine Render Worker..."
        : "Dispatching manifest to Cloud Render Worker..."
    );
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
      showToast(
        localRenderEnabled
          ? "Local render worker started on this machine."
          : "Dispatched to cloud render worker."
      );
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
    setManifest(null);
    setImagenPreviews({});
    setVideoPreviews({});
    setRenderStatus(null);
    const fullTopic =
      story.trendKeyword && story.title !== story.trendKeyword
        ? `${story.trendKeyword} — ${story.title}`
        : story.trendKeyword || story.title;
    setTopic(fullTopic);
    const contextParts = [
      story.approxTraffic
        ? `Trending Now in India (${story.approxTraffic} live searches)`
        : "",
      story.hookIdea || "",
      story.relatedHeadlines && story.relatedHeadlines.length > 0
        ? `Related Headlines: ${story.relatedHeadlines.join(" | ")}`
        : "",
    ].filter(Boolean);
    setSelectedHookNote(contextParts.join(". "));
    setProductionMode("real_news");
    if (preset) {
      handleStylePresetChange(preset);
    }
    setActiveView("director");
    showToast("Loaded live trend into Editor.");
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
        subtitle="Enter your studio access passcode to manage and render vertical videos."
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
      {/* Ultra-Clean Mobile-Responsive Top Bar */}
      <header className="sticky top-0 z-40 h-[54px] px-3.5 sm:px-6 bg-panel/95 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {activeView !== "projects" ? (
            <button
              type="button"
              onClick={() => {
                setActiveView("projects");
                void loadProjectsHistory(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d1d5db] hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Projects</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveView("projects")}
              className="font-display font-extrabold text-[15px] tracking-tight text-white whitespace-nowrap"
            >
              Reel Factory
            </button>
          )}

          {activeView === "director" && (
            <>
              <span className="text-white/15 hidden sm:inline">/</span>
              <span className="text-xs text-[#9ca3af] truncate max-w-[160px] sm:max-w-[300px] hidden sm:inline">
                {manifest?.topicTitle || topic || "New Video"}
              </span>
            </>
          )}
          {activeView === "discovery" && (
            <>
              <span className="text-white/15 hidden sm:inline">/</span>
              <span className="text-xs text-[#9ca3af] hidden sm:inline">
                Discover Stories
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium text-[#a1a7b3] hover:text-white hover:bg-surface transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </Link>

          {activeView === "director" ? (
            <button
              type="button"
              onClick={handleDispatchRender}
              disabled={!manifest || Boolean(busyMsg)}
              className="px-3 sm:px-3.5 py-1.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              Render
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setNewProjectModalOpen(true)}
              className="inline-flex items-center gap-1 px-3 sm:px-3.5 py-1.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Project</span>
              <span className="sm:hidden">New</span>
            </button>
          )}

          {!localMode && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="p-1.5 rounded-md text-[#8b92a1] hover:text-white hover:bg-surface transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Inline Feedback Banners */}
      {errorMsg && (
        <div className="mx-3.5 sm:mx-6 mt-3 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center justify-between gap-4">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg("")}
            className="text-red-200 hover:text-white text-[11px] font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      {busyMsg && (
        <div className="mx-3.5 sm:mx-6 mt-3 rounded-md border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{busyMsg}</span>
        </div>
      )}

      {/* Active View */}
      <main className="flex-1">
        {activeView === "projects" && (
          <ProjectsHistoryView
            projects={allProjects}
            r2Usage={r2Usage}
            r2Configured={r2Configured}
            localRenderEnabled={localRenderEnabled}
            loading={loadingProjects}
            activeJobId={manifest?.jobId}
            onRefresh={(force) => void loadProjectsHistory(force, true)}
            onOpenProject={(id) => void loadSavedJobFromR2(id)}
            onDeleteProject={handleDeleteProject}
            onPruneMp4={handlePruneMp4}
            onClearTrendsCache={handleClearTrendsCache}
            onPruneOldestMp4s={handlePruneOldestMp4s}
            onNewProject={() => setNewProjectModalOpen(true)}
          />
        )}

        {activeView === "discovery" && (
          <DiscoveryDesk
            discoverMode={discoverMode}
            onDiscoverModeChange={handleDiscoverModeChange}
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
            onStartOriginalStory={() => startBlankProject()}
          />
        )}

        {activeView === "director" && (
          <DirectorWorkspace
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            productionMode={productionMode}
            onProductionModeChange={(nextMode) => {
              setProductionMode(nextMode);
              if (manifest) {
                setManifest({ ...manifest, productionMode: nextMode });
              }
            }}
            stylePreset={stylePreset}
            onStylePresetChange={handleStylePresetChange}
            customArtDirection={customArtDirection}
            onCustomArtDirectionChange={setCustomArtDirection}
            sceneCountHint={sceneCountHint}
            onSceneCountHintChange={setSceneCountHint}
            freeKeyOnlyMode={freeKeyOnlyMode}
            characters={characters}
            activeCastIds={activeCastIds}
            onToggleActiveCast={toggleActiveCast}
            onCreateCharacter={handleCreateCharacter}
            onGoToDiscovery={handleChooseDiscover}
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
            videoPreviews={videoPreviews}
            localRenderEnabled={localRenderEnabled}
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
            onStageRealMedia={handleStageRealMedia}
            onDispatchRender={() => void handleDispatchRender()}
            renderStatus={renderStatus}
            onCopyFeedback={showToast}
          />
        )}
      </main>

      {/* New Project Chooser Modal (Discover vs Own Script) */}
      <NewProjectModal
        open={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        onChooseDiscover={handleChooseDiscover}
        onChooseOwnScript={() => startBlankProject()}
      />

      {toastMsg && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 rounded-md bg-elevated border border-tungsten/50 px-4 py-2.5 text-xs text-white shadow-xl text-center sm:text-left">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
